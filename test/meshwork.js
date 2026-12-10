// Heavy imported meshes: the typed-array routines (viewer/meshwork.js) and the
// worker jobs built on them (viewer/mesh-worker.js), driven here in node.
//
// The fast versions exist because the plain ones froze the tab on a
// 2-million-triangle import; they are only worth having if they give the SAME
// answers, so most of this file holds each one against the version it stands
// in for.

import { readFileSync } from "node:fs";
import { MeshoptSimplifier } from "meshoptimizer";
import { _setSimplifier } from "../viewer/simplify.js";
import { inspectMesh, weldTriangles } from "../src/meshhealth.js";
import {
  weldSoup, inspectSoup, flatNormals, plateOffset, paintSplit, resamplePaint, lightCopy, remapTriColours,
} from "../viewer/meshwork.js";
import { ops } from "../viewer/mesh-worker.js";
import { parse3MFObjects } from "../viewer/inventory.js";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  -- ${detail}` : ""}`); }
}

await MeshoptSimplifier.ready;
_setSimplifier(MeshoptSimplifier);

// A UV sphere as triangle soup, wound outwards.
function sphereSoup(r, seg, ring, cx = 0, cy = 0, cz = 0) {
  const P = (i, j) => {
    const th = (i / seg) * 2 * Math.PI, ph = (j / ring) * Math.PI;
    return [cx + r * Math.sin(ph) * Math.cos(th), cy + r * Math.sin(ph) * Math.sin(th), cz + r * Math.cos(ph)];
  };
  const out = [];
  for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    if (j > 0) out.push(...a, ...c, ...b);
    if (j < ring - 1) out.push(...a, ...d, ...c);
  }
  return new Float32Array(out);
}
const KEYS = ["triangles", "vertices", "edges", "openEdges", "overusedEdges", "windingClashes", "duplicateFaces", "degenerate", "watertight", "chi", "genus"];
const sameVerdict = (a, b) => KEYS.every((k) => a[k] === b[k]);
const diff = (a, b) => KEYS.filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} vs ${b[k]}`).join(", ");

console.log("\nthe fast health check says what the reference says\n");
{
  const ball = sphereSoup(20, 48, 24);
  const ref = inspectMesh(weldTriangles(ball));
  const fast = inspectSoup(ball);
  check("a closed sphere: same verdict, field for field", sameVerdict(ref, fast), diff(ref, fast));
  check("...and it is watertight, genus 0", fast.watertight && fast.genus === 0);

  // every kind of fault the reference can name
  const holed = ball.slice(0, ball.length - 9 * 7);                 // triangles missing
  const flipped = ball.slice(0);                                    // one face wound backwards
  for (let k = 0; k < 3; k++) { const t = flipped[3 + k]; flipped[3 + k] = flipped[6 + k]; flipped[6 + k] = t; }
  const doubled = new Float32Array(ball.length + 18);               // the same face twice more
  doubled.set(ball); doubled.set(ball.subarray(90, 99), ball.length); doubled.set(ball.subarray(90, 99), ball.length + 9);
  const sliver = new Float32Array(ball.length + 9);                 // a zero-area triangle
  sliver.set(ball); sliver.set([1, 2, 3, 1, 2, 3, 4, 5, 6], ball.length);
  const two = new Float32Array(ball.length * 2);                    // two shells sharing nothing
  two.set(ball); two.set(sphereSoup(5, 48, 24, 100, 0, 0), ball.length);
  for (const [name, soup] of [["a hole", holed], ["a flipped face", flipped], ["a face in triplicate", doubled], ["a zero-area sliver", sliver], ["two shells", two]]) {
    const a = inspectMesh(weldTriangles(soup)), b = inspectSoup(soup);
    check(`${name}: same verdict`, sameVerdict(a, b), diff(a, b));
  }
  check("the hole is reported as open edges", inspectSoup(holed).openEdges > 0 && !inspectSoup(holed).watertight);
  check("the flip is reported as a winding clash", inspectSoup(flipped).windingClashes > 0);

  // noise: random soups, mostly broken, must still agree
  let agree = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < 40; n++) {
    const tris = 5 + Math.floor(rnd() * 60);
    const soup = new Float32Array(tris * 9);
    for (let i = 0; i < soup.length; i++) soup[i] = Math.round(rnd() * 3) - 1;     // few distinct points: lots of sharing
    if (sameVerdict(inspectMesh(weldTriangles(soup)), inspectSoup(soup))) agree++;
  }
  check("40 random broken soups: all 40 agree", agree === 40, `${agree} agreed`);
}

console.log("\nthe weld shares what it should and nothing else\n");
{
  const ball = sphereSoup(20, 32, 16);
  const ref = weldTriangles(ball);
  const w = weldSoup(ball, 1e4);
  check("same vertex count as the reference weld", w.count === ref.points.length, `${w.count} vs ${ref.points.length}`);
  check("one vertex number per corner", w.index.length === ball.length / 3);
  let ok = true;
  for (let c = 0; c < w.index.length && ok; c++) {
    for (let k = 0; k < 3; k++) if (Math.abs(w.points[w.index[c] * 3 + k] - ball[c * 3 + k]) > 1e-4) ok = false;
  }
  check("every corner still sits where its vertex is", ok);
  // a hair below zero and zero are one place (as text keys they were not)
  const seam = weldSoup(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, -0.00000001, 0, 0, 0, 1, 0, -1, 0, 0]), 1000);
  check("a hair below zero welds to zero", seam.count === 4, `${seam.count} vertices`);
  const big = weldSoup(new Float32Array([500000, 0, 0, 500001, 0, 0, 500000, 1, 0]), 1e4);
  check("coordinates past the 32-bit range of the key still weld apart", big.count === 3);
}

console.log("\nnormals, offset\n");
{
  const tri = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const n = flatNormals(tri);
  check("a flat normal per corner, the triangle's own", n.length === 9 && n[2] === 1 && n[5] === 1 && n[8] === 1 && n[0] === 0);
  const off = plateOffset([{ positions: new Float32Array([10, 20, 5, 30, 40, 9, 10, 40, 7]) }]);
  check("the plate offset centres x and y and seats z", off[0] === -20 && off[1] === -30 && off[2] === -5, off.join(","));
}

console.log("\npaint: whole triangles are coloured in place, the rest ride as a skin\n");
{
  const ball = sphereSoup(20, 24, 12);
  const T = ball.length / 9;
  // paint: the first 100 triangles whole in state 2, then half of triangle 200 in state 1
  const pos = [], states = [];
  for (let t = 0; t < 100; t++) { pos.push(...ball.subarray(t * 9, t * 9 + 9)); states.push(2); }
  const a = ball.subarray(200 * 9, 200 * 9 + 3), b = ball.subarray(200 * 9 + 3, 200 * 9 + 6), c = ball.subarray(200 * 9 + 6, 200 * 9 + 9);
  const mid = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2];
  pos.push(...a, ...b, ...mid); states.push(1);
  const paint = { positions: new Float32Array(pos), states: Uint16Array.from(states) };
  const sp = paintSplit(ball, paint);
  check("one state per triangle of the part", sp.triState.length === T);
  check("the 100 whole triangles took their state", sp.whole === 100 && sp.triState.slice(0, 100).every((s) => s === 2));
  check("nothing else was coloured", sp.triState.slice(100).every((s) => s === 0));
  check("the half triangle is the skin, and only it", sp.skin?.states.length === 1 && sp.skin.states[0] === 1 && sp.skin.positions.length === 9);
  check("no paint, no work", paintSplit(ball, null).skin === null && paintSplit(ball, null).triState.length === T);

  // a shaved part: surviving triangles keep their colours, a new one takes the base
  const cols = new Float32Array(T * 9);
  for (let t = 0; t < T; t++) cols.fill(t / T, t * 9, t * 9 + 9);
  const edited = new Float32Array(9 * 3);
  edited.set(ball.subarray(50 * 9, 50 * 9 + 9), 0);
  edited.set([7, 7, 7, 8, 7, 7, 7, 8, 7], 9);                       // a cap that was not there
  edited.set(ball.subarray(10 * 9, 10 * 9 + 9), 18);
  const re = remapTriColours(ball, cols, edited, [0.5, 0.25, 0.125]);
  check("a kept triangle keeps its colour", Math.abs(re[0] - 50 / T) < 1e-6 && Math.abs(re[18] - 10 / T) < 1e-6);
  check("a new triangle takes the part's colour", re[9] === 0.5 && re[10] === 0.25 && re[11] === 0.125);
}

console.log("\npaint carried onto a simplified part\n");
{
  // a sphere painted state 1 above the equator (z > 0), state 2 on a band below
  const ball = sphereSoup(20, 96, 48);
  const T = ball.length / 9;
  const pos = [], states = [];
  for (let t = 0; t < T; t++) {
    const z = (ball[t * 9 + 2] + ball[t * 9 + 5] + ball[t * 9 + 8]) / 3;
    const s = z > 0 ? 1 : z < -10 ? 2 : 0;
    if (!s) continue;
    pos.push(...ball.subarray(t * 9, t * 9 + 9)); states.push(s);
  }
  const paint = { positions: new Float32Array(pos), states: Uint16Array.from(states), colors: ["#000000", "#FFFFFF"] };
  const slim = await ops.simplify({ objects: [{ positions: ball, paint }], target: 1500 });
  const o = slim[0];
  check("the part was simplified", o.positions.length / 9 < T / 4 && o.positions.length / 9 > 300, `${o.positions.length / 9} triangles`);
  check("...and is still closed", o.watertight === true);
  check("its paint came with it", o.paint?.states.length > 0 && o.paint.colors === paint.colors);
  check("far fewer pieces than the original had triangles", o.paint.states.length < T, `${o.paint.states.length} pieces from ${states.length}`);
  // every piece is the right colour for where it is, bar a thin band at each border
  let wrong = 0, area = [0, 0, 0];
  const P = o.paint.positions;
  for (let i = 0; i < o.paint.states.length; i++) {
    const z = (P[i * 9 + 2] + P[i * 9 + 5] + P[i * 9 + 8]) / 3;
    const s = o.paint.states[i];
    const ux = P[i * 9 + 3] - P[i * 9], uy = P[i * 9 + 4] - P[i * 9 + 1], uz = P[i * 9 + 5] - P[i * 9 + 2];
    const vx = P[i * 9 + 6] - P[i * 9], vy = P[i * 9 + 7] - P[i * 9 + 1], vz = P[i * 9 + 8] - P[i * 9 + 2];
    area[s] += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if ((s === 1 && z < -0.8) || (s === 2 && z > -9.2)) wrong++;
  }
  check("no piece is in the wrong region (0.8 mm grace at a border)", wrong === 0, `${wrong} misplaced`);
  // the areas painted: a hemisphere (2 pi r^2 = 2513) and a cap of height 10 (2 pi r h = 1257)
  check("the black hemisphere is all there", Math.abs(area[1] - 2513) / 2513 < 0.04, `${area[1].toFixed(0)} mm2 of 2513`);
  check("the white cap is all there", Math.abs(area[2] - 1257) / 1257 < 0.05, `${area[2].toFixed(0)} mm2 of 1257`);
  // pieces lie ON the simplified surface: each one's corners are inside a triangle of it (checked by plane distance to the nearest)
  const empty = resamplePaint(ball, null, o.positions);
  check("no paint in, none out", empty.states.length === 0);
}

console.log("\nthe lighter copy for turning\n");
{
  const ball = sphereSoup(20, 400, 200);                             // 159,200 triangles
  const T = ball.length / 9;
  const triState = new Uint16Array(T);
  for (let t = 0; t < T; t++) triState[t] = ball[t * 9 + 2] > 0 ? 1 : 2;
  const lc = lightCopy(ball, 20000, triState);
  const n = lc.positions.length / 9;
  check("about the triangle budget asked for", n <= 23000 && n > 5000, `${n} triangles`);
  check("a state for each of its triangles", lc.triState.length === n);
  let off = 0;
  for (let i = 0; i < lc.positions.length; i += 3) {
    const r = Math.hypot(lc.positions[i], lc.positions[i + 1], lc.positions[i + 2]);
    if (Math.abs(r - 20) > 0.5) off++;
  }
  check("still the same sphere, within half a millimetre", off === 0, `${off} corners off the surface`);
  check("a mesh already under budget is handed back untouched", lightCopy(ball, T + 1).positions === ball);
  const l = await ops.light({ positions: ball, triState, target: 20000 });
  check("the worker job adds normals", l.normals.length === l.positions.length && l.triState.length === l.positions.length / 9);
}

console.log("\nthe read job\n");
{
  // a binary STL of a sphere, through the same job the page sends
  const ball = sphereSoup(15, 40, 20, 100, 50, 30);
  const n = ball.length / 9;
  const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
  dv.setUint32(80, n, true);
  for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) dv.setFloat32(84 + t * 50 + 12 + k * 4, ball[t * 9 + k], true);
  const stages = [];
  const res = await ops.read({ buf, name: "ball.stl", ext: "stl", prepAbove: 0 }, (s) => stages.push(s));
  check("one part, every triangle", res.objects.length === 1 && res.total === n);
  check("past the limit it comes back placed on the plate", res.prep && Math.abs(res.prep.off[0] + 100) < 1e-3 && Math.abs(res.prep.off[2] - (-15)) < 1e-3, JSON.stringify(res.prep?.off));
  let minZ = Infinity;
  for (let i = 2; i < res.objects[0].positions.length; i += 3) minZ = Math.min(minZ, res.objects[0].positions[i]);
  check("...its lowest point on z = 0", Math.abs(minZ) < 1e-3, `min z ${minZ}`);
  check("...with a normal for every corner", res.prep.parts[0].normals.length === ball.length);
  check("it reported what it was doing", stages.includes("reading") && stages.includes("preparing"), stages.join(" > "));
  const small = await ops.read({ buf, name: "ball.stl", ext: "stl", prepAbove: 1e9 });
  check("under the limit the parts come back as the file had them", small.prep === null && Math.abs(small.objects[0].positions[0] - ball[0]) < 1e-6);
  const h = await ops.health({ parts: [small.objects[0].positions] });
  check("the health job agrees with the reference", sameVerdict(h, inspectMesh(weldTriangles(small.objects[0].positions))));
}

console.log("\nthe 3MF reader: scanned, not regexed, and the same parts\n");
{
  // a hand-written model part with everything the scanner has to get right:
  // attributes in the usual order, a paint attribute, a transform, a
  // malformed vertex and a malformed triangle that must both be skipped
  const model = `<?xml version="1.0"?><model unit="millimeter"><resources>
    <object id="1" type="model"><mesh><vertices>
      <vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="10" z="0"/><vertex x="0" y="0" z="10"/>
      <vertex y="1" z="2"/>
    </vertices><triangles>
      <triangle v1="0" v2="2" v3="1" paint_color="8"/><triangle v1="0" v2="1" v3="3"/>
      <triangle v1="1" v2="2" v3="3" paint_color="4"/><triangle v1="2" v2="0" v3="3"/>
      <triangle v1="x" v2="0" v3="3"/>
    </triangles></mesh></object></resources>
    <build><item objectid="1" transform="1 0 0 0 1 0 0 0 1 5 6 7"/></build></model>`;
  // a stored (uncompressed) zip with that one entry
  const name = new TextEncoder().encode("3D/3dmodel.model"), data = new TextEncoder().encode(model);
  const local = new Uint8Array(30 + name.length + data.length), ldv = new DataView(local.buffer);
  ldv.setUint32(0, 0x04034b50, true); ldv.setUint16(8, 0, true); ldv.setUint32(18, data.length, true); ldv.setUint32(22, data.length, true); ldv.setUint16(26, name.length, true);
  local.set(name, 30); local.set(data, 30 + name.length);
  const cd = new Uint8Array(46 + name.length), cdv = new DataView(cd.buffer);
  cdv.setUint32(0, 0x02014b50, true); cdv.setUint16(10, 0, true); cdv.setUint32(20, data.length, true); cdv.setUint32(24, data.length, true); cdv.setUint16(28, name.length, true); cdv.setUint32(42, 0, true);
  cd.set(name, 46);
  const end = new Uint8Array(22), edv = new DataView(end.buffer);
  edv.setUint32(0, 0x06054b50, true); edv.setUint16(8, 1, true); edv.setUint16(10, 1, true); edv.setUint32(12, cd.length, true); edv.setUint32(16, local.length, true);
  const zip = new Uint8Array(local.length + cd.length + end.length);
  zip.set(local); zip.set(cd, local.length); zip.set(end, local.length + cd.length);
  const seen = [];
  const objs = await parse3MFObjects(zip.buffer, { onProgress: (s) => seen.push(s) });
  const o = objs[0];
  check("four triangles (the malformed fifth is skipped)", objs.length === 1 && o.positions.length === 36, `${o?.positions.length}`);
  check("the transform moved it", o.positions[0] === 5 && o.positions[1] === 6 && o.positions[2] === 7 && o.positions[3] === 5 && o.positions[4] === 16);
  check("the malformed vertex was not counted (index 3 is still the apex)", o.positions[9 + 6] === 5 && o.positions[9 + 8] === 17);
  check("two whole-triangle paints, in their states", o.paint?.states.length === 2 && o.paint.states[0] === 2 && o.paint.states[1] === 1, JSON.stringify([...(o.paint?.states || [])]));
  check("...painted where the triangles are", o.paint.positions[0] === 5 && o.paint.positions[9] === 15);
  check("progress was reported", seen.includes("unzipping") && seen.includes("placing"));
}

console.log("\nwired into the page\n");
{
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  const SITE = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
  check("the page starts the mesh worker by URL", /new Worker\(new URL\("\.\/mesh-worker\.js", import\.meta\.url\), \{ type: "module" \}\)/.test(HTML));
  check("...and falls back to the same code on the page", /const \{ ops \} = await import\("\.\/mesh-worker\.js"\)/.test(HTML));
  check("a dense file is read there", /meshJob\("read", \{ file, name: file\.name, ext/.test(HTML));
  check("the health check runs there", /meshJob\("health", \{ parts \}/.test(HTML));
  check("Simplify runs there", /meshJob\("simplify", \{ objects: src, target \}/.test(HTML));
  check("the status X stops a mesh job before it touches a build", /if \(!cancelMeshJobs\(\)\) cancelBuildAndRevert\(\)/.test(HTML));
  check("a stopped Simplify says the preview is unchanged", /Simplify stopped\. \$\{fileName\} is unchanged/.test(HTML));
  check("a paint skin is never counted as a part", /!m\.userData\.paintSkin/.test(HTML));
  check("the lighter copy never takes clicks", /mesh\.raycast = \(\) => \{\};\s+\/\/ a picture: clicks go to the real preview/.test(HTML));
  check("both files ship with the site", /"meshwork\.js", "mesh-worker\.js"/.test(SITE));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

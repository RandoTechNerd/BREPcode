// QR / DataMatrix / picture QR wrapped onto curved faces: codes.js `wrap`.
// Every piece of the plate and every square must sit ON the curve (its centre
// at the surface radius plus its own height), the code must keep its size
// along the surface, and no piece may float off it.

import { Matrix4, Vector3 } from "three";
import { packGrid, makePictureQrOp } from "../viewer/codes.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};
console.log("\ncodewrap — codes laid onto curved faces\n");

// a 21 x 21 test pattern (finder-like corners plus a checker), packed as the maker does
const N = 21;
const modules = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) =>
  (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7) || ((x + y) % 3 === 0)));
const grid = packGrid(modules, N);
const op = makePictureQrOp();

// every box in the tree, as { centre, top, bottom } in world space
function boxes(shape) {
  const out = [];
  const walk = (n, M, color) => {
    if (!n) return;
    color = n.color ?? color;
    if (n.kind === "xform") return walk(n.child, new Matrix4().multiplyMatrices(M, n.matrix), color);
    if (n.kind === "group" || n.kind === "op") return n.children.forEach((c) => walk(c, M, color));
    if (n.kind === "prim" && n.code === "P.CU") {
      const { sizeX: x, sizeY: y, sizeZ: z } = n.params;
      out.push({
        centre: new Vector3(x / 2, y / 2, z / 2).applyMatrix4(M),
        top: new Vector3(x / 2, y / 2, z).applyMatrix4(M),
        bottom: new Vector3(x / 2, y / 2, 0).applyMatrix4(M),
        color,
      });
    }
  };
  walk(shape, new Matrix4(), null);
  return out;
}

const module = 1.2, base = 0.6, relief = 0.8;
const flat = boxes(op({ size: N, grid, module, base, relief, center: true }));
check("flat code unchanged by the new option", flat.length >= 1 && flat.every((b) => b.bottom.z >= -1e-9), `${flat.length} boxes, lowest ${Math.min(...flat.map((b) => b.bottom.z))}`);

// a bottle: radius 20 about an axis along the code's own Y
{
  const R = 20;
  const bs = boxes(op({ size: N, grid, module, base, relief, center: true, wrap: { rx: R } }));
  const radial = (p) => Math.hypot(p.x, p.z + R);      // distance from the axis at (0, *, -R)
  const tops = bs.map((b) => radial(b.top) - R);
  const plateTops = tops.filter((t) => Math.abs(t - base) < 0.05).length;
  const squareTops = tops.filter((t) => Math.abs(t - base - relief) < 0.05).length;
  check("cylinder: every piece's top lies on the curve (plate at base, squares at base + relief)", plateTops + squareTops === bs.length, `${bs.length - plateTops - squareTops} off`);
  check("cylinder: the plate reaches into the surface, the squares into the plate", bs.every((b) => radial(b.bottom) <= R + (radial(b.top) - R > base + 0.05 ? base : 0) + 1e-6));
  const span = Math.max(...bs.map((b) => Math.atan2(b.centre.x, b.centre.z + R))) - Math.min(...bs.map((b) => Math.atan2(b.centre.x, b.centre.z + R)));
  const plateW = (N + 8) * module;
  check("cylinder: the code keeps its width along the surface", Math.abs(span * R - plateW) < 2.5, `${(span * R).toFixed(1)} vs ${plateW.toFixed(1)} mm`);
  check("cylinder: straight along the axis (no bend in Y)", bs.every((b) => Math.abs(b.centre.y) <= (N + 8) * module / 2 + 1e-6));
}

// the inside of a ring: concave, radius -15
{
  const R = -15;
  const bs = boxes(op({ size: N, grid, module, base, relief, center: true, wrap: { rx: R } }));
  const radial = (p) => Math.hypot(p.x, p.z + R);      // centre of curvature ABOVE, at z = 15
  check("concave: squares stand inward from the curve", bs.every((b) => radial(b.top) < Math.abs(R) + 1e-6) && bs.some((b) => radial(b.top) < Math.abs(R) - base - relief + 0.05));
}

// a ball: both ways, radius 25
{
  const R = 25;
  const bs = boxes(op({ size: N, grid, module, base, relief, center: true, wrap: { rx: R, ry: R } }));
  const d = bs.map((b) => b.top.distanceTo(new Vector3(0, 0, -R)) - R);
  check("sphere: every top within 0.1 mm of the ball's radius plus its height", d.every((t) => Math.abs(t - base) < 0.1 || Math.abs(t - base - relief) < 0.1), `worst ${Math.max(...d.map((t) => Math.min(Math.abs(t - base), Math.abs(t - base - relief)))).toFixed(3)}`);
}

// colours survive the wrap (two-colour 3MF printing depends on them)
{
  const bs = boxes(op({ size: N, grid, module, base, center: true, wrap: { rx: 18 } }));
  const cols = new Set(bs.map((b) => b.color));
  check("wrapped code keeps a dark and a light colour", cols.size === 2, [...cols].join(","));
}

// size is the grid's square count, not mm: a hand-edited size must not
// scramble the code; width (mm) is how to resize it
{
  const right = boxes(op({ size: N, grid, module, center: true }));
  const wrong = boxes(op({ size: 40, grid, module, center: true }));
  const same = right.length === wrong.length && right.every((b, i) => b.centre.distanceTo(wrong[i].centre) < 1e-9);
  check("a wrong size still builds the code the grid holds", same);
  // the plate's real width: corners of every box (flat codes merge into few solids)
  const xs = [];
  const walk = (n, M) => {
    if (!n) return;
    if (n.kind === "xform") return walk(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
    if (n.children) return n.children.forEach((c) => walk(c, M));
    if (n.kind === "prim" && n.code === "P.CU") {
      const { sizeX: x, sizeY: y, sizeZ: z } = n.params;
      for (let i = 0; i < 8; i++) xs.push(new Vector3(i & 1 ? x : 0, i & 2 ? y : 0, i & 4 ? z : 0).applyMatrix4(M).x);
    }
  };
  walk(op({ size: N, grid, width: 60, center: true }), new Matrix4());
  const w = Math.max(...xs) - Math.min(...xs);
  check("width sets the whole code's width in mm", Math.abs(w - 60) < 1e-6, `${w.toFixed(3)} mm`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

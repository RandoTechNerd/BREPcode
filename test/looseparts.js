// Print Lab: Separate loose parts (viewer/tools/looseparts.js).
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  -- ${detail}` : ""}`); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const LP = await import("../viewer/tools/looseparts.js");
const EX = await import("../viewer/exporters.js");
const KIT = await import("../viewer/tools/_kit.js");

// an axis box as 12 outward triangles (inward when flip)
function box([x0, y0, z0], [x1, y1, z1], flip = false) {
  const c = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  const out = [];
  for (const t of f) { const tt = flip ? [t[0], t[2], t[1]] : t; for (const i of tt) out.push(...c[i]); }
  return out;
}
const join = (...a) => new Float32Array(a.flat());
const noTick = { tick: null };

// every edge shared by exactly two triangles
function closed(tris) {
  const { faces } = KIT.weld(tris, 1e-4);
  const e = new Map();
  for (let i = 0; i < faces.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = faces[i + k], b = faces[i + (k + 1) % 3];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    e.set(key, (e.get(key) || 0) + 1);
  }
  return [...e.values()].every((n) => n === 2);
}

// 1. three separate boxes + a speck of debris
{
  const tris = join(box([0, 0, 0], [20, 20, 20]), box([30, 0, 0], [40, 10, 10]), box([0, 30, 0], [5, 35, 5]), box([50, 50, 0], [50.3, 50.3, 0.3]));
  const pieces = await LP.splitLoose(tris, noTick);
  check("four loose pieces found", pieces.length === 4, `${pieces.length}`);
  check("biggest first (8000, 1000, 125, 0.027 mm³)",
    near(pieces[0].volume, 8000, 1e-3) && near(pieces[1].volume, 1000, 1e-3) && near(pieces[2].volume, 125, 1e-3) && near(pieces[3].volume, 0.027, 1e-4),
    pieces.map((p) => p.volume.toFixed(3)).join(", "));
  check("12 triangles each", pieces.every((p) => p.triCount === 12));
  check("sizes measured (20 × 20 × 20, 10 × 10 × 10)", pieces[0].size.every((v) => near(v, 20, 1e-5)) && pieces[1].size.every((v) => near(v, 10, 1e-5)));
  check("every piece is closed (each edge on two triangles)", pieces.every((p) => closed(p.tris)));
  const keep = LP.keepByVolume(pieces, 1);
  check("1% threshold unticks only the debris", keep.join() === "true,true,true,false", keep.join());
  check("5% threshold also drops the 125 mm³ box (1.6%)", LP.keepByVolume(pieces, 5).join() === "true,true,false,false");
  check("0% keeps everything", LP.keepByVolume(pieces, 0).every(Boolean));

  // 3MF: one object per piece, laid out on the bed
  const parts = pieces.slice(0, 3).map((p, i) => ({ name: `part ${i + 1}`, groups: [LP.toGroup(p.tris, LP.PIECE_COLOURS[i])] }));
  check("toGroup welds a box to 8 corners and 12 triangles", parts[0].groups[0].verts.length === 8 && parts[0].groups[0].tris.length === 12);
  const [f] = EX.partsPlate3MF(null, "kit", { parts, plate: { x: 180, y: 180 } });
  const xml = new TextDecoder().decode(f.bytes);
  check("3MF holds three separate parts on one plate", f.parts === 3 && f.plates === 1, JSON.stringify({ parts: f.parts, plates: f.plates }));
  check("3MF names the parts", xml.includes("kit — part 1") && xml.includes("kit — part 3"));
  const layout = EX.layoutOnPlates(parts, { x: 180, y: 180 });
  check("every part stands on the bed (z from 0)", layout[0].every(({ part, dz }) => near(Math.min(...part.groups[0].verts.map((v) => v[2])) + dz, 0, 1e-6)));

  const code = LP.piecesCode(["kit-part-1.stl", "kit-part-2.stl"], ["#4f8cff", "#f28e2b"], "kit");
  check("editor code is an assembly of named, coloured importedMesh parts", /assembly\(\{\n\s+part_1: \{ shape: importedMesh\("kit-part-1\.stl"\), color: "#4f8cff" \},\n\s+part_2: \{ shape: importedMesh\("kit-part-2\.stl"\), color: "#f28e2b" \},\n\}\)/.test(code), code);
  check("one part needs no assembly()", !/assembly\(|group\(/.test(LP.piecesCode(["a.stl"], ["#fff"])));
}

// 2. a hollow box: the inward inner shell is a cavity and stays with its outer piece
{
  const tris = join(box([0, 0, 0], [40, 40, 40]), box([2, 2, 2], [38, 38, 38], true));
  const pieces = await LP.splitLoose(tris, noTick);
  check("hollow box stays one piece", pieces.length === 1, `${pieces.length}`);
  check("its volume is the shell: 40³ - 36³ = 17344", near(pieces[0]?.volume, 17344, 1e-2), pieces[0]?.volume);
  check("the cavity is counted", pieces[0]?.cavities === 1);
  check("24 triangles (outer and inner)", pieces[0]?.triCount === 24);
}

// 3. a ball in a cage: an outward box INSIDE the cavity is its own piece
{
  const tris = join(box([0, 0, 0], [40, 40, 40]), box([2, 2, 2], [38, 38, 38], true), box([10, 10, 10], [20, 20, 20]));
  const pieces = await LP.splitLoose(tris, noTick);
  check("cage and the loose block inside are two pieces", pieces.length === 2, `${pieces.length}`);
  check("cage keeps its cavity (17344 mm³), block is 1000 mm³", near(pieces[0].volume, 17344, 1e-2) && near(pieces[1].volume, 1000, 1e-3) && pieces[0].cavities === 1);
}

// 4. two hollow boxes side by side: each cavity goes to the right outer piece
{
  const tris = join(box([0, 0, 0], [20, 20, 20]), box([60, 0, 0], [100, 40, 40]), box([62, 2, 2], [98, 38, 38], true), box([2, 2, 2], [18, 18, 18], true));
  const pieces = await LP.splitLoose(tris, noTick);
  check("two pieces, each with its own cavity", pieces.length === 2 && pieces.every((p) => p.cavities === 1));
  check("volumes 17344 and 20³ - 16³ = 3904", near(pieces[0].volume, 17344, 1e-2) && near(pieces[1].volume, 3904, 1e-2), pieces.map((p) => p.volume).join(", "));
}

// 5. pieces that touch at a shared corner are one piece; weld tolerance closes float noise
{
  const a = box([0, 0, 0], [10, 10, 10]);
  const b = box([10, 0, 0], [20, 10, 10]).map((v) => v + (Math.random() - 0.5) * 2e-6);
  const pieces = await LP.splitLoose(join(a, b), noTick);
  check("two boxes sharing a face weld into one piece", pieces.length === 1, `${pieces.length}`);
}

// 6. a big model, with the yielding path, stays quick
{
  const many = [];
  for (let i = 0; i < 2000; i++) many.push(box([i * 3, 0, 0], [i * 3 + 2, 2, 2]));
  const tris = join(...many);
  const t0 = performance.now();
  const pieces = await LP.splitLoose(tris);
  const ms = performance.now() - t0;
  check(`2000 boxes (24k triangles) split into 2000 pieces in ${ms.toFixed(0)} ms`, pieces.length === 2000 && ms < 3000);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

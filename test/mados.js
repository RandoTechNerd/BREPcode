// MADOS blocks (src/mados.js) and the MADOS builder's pure half
// (viewer/madosbuilder.js): the face grids, the code it writes and reads
// back, which face prints down, and real builds with the official joint
// shapes from viewer/mados/.

import { readFileSync, existsSync } from "node:fs";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import {
  MADOS, MADOS_FACE_NAMES, madosSpec, madosFaceGrid, madosFacePattern, madosJoints, madosAssets, madosAssetName,
  madosTally, madosPrintFace, madosQuarterTurn, madosCellPoint, madosBlock, madosModules,
} from "../src/mados.js";
import { blockCode, parseBlockCode, paintFace, isMadosUrl, PRESETS, blockName, KITS, kitCode, parseKitCode } from "../viewer/madosbuilder.js";
import { madosKitAssets, madosKitCount, madosKitLayout, madosLabelText, madosLabelFace } from "../src/mados.js";
import { orderRows, orderText, soupVolume, takeApartOrder } from "../viewer/madosassembly.js";
import { SAMPLER_KIT, STARTERS, groupCubes, madosAutoPieces, madosPiecesKit, stampSize, parseKitFile } from "../src/madoskits.js";
import { gunzipSync } from "node:zlib";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); } else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};
const ASSETS = new URL("../viewer/mados/", import.meta.url);
const register = (spec) => { for (const n of madosAssets(spec)) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS))); };

async function measure(shape) {
  const out = await build(shape);
  const stl = toSTL(out, "s");
  const v = [...stl.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of v) for (let a = 0; a < 3; a++) { if (p[a] < lo[a]) lo[a] = p[a]; if (p[a] > hi[a]) hi[a] = p[a]; }
  let vol = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  return { lo, hi, vol: Math.abs(vol), engine: out.engine, solids: out.solids.length };
}
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t;

console.log("\nassets: every joint, every strength\n");
{
  const names = ["mados-socket.stl", "mados-core.stl"];
  for (const m of ["snap", "halfsnap", "twist", "diagonal"]) for (let s = 0; s <= 9; s++) names.push(madosAssetName(m, s));
  const missing = names.filter((n) => !existsSync(new URL(n.slice(6), ASSETS)));
  check("42 joint and core files ship in viewer/mados", missing.length === 0, missing.join(", "));
  check("strength is clamped to 0..9", madosAssetName("snap", 14) === "mados-snap-9.stl" && madosAssetName("twist", -2) === "mados-twist-0.stl");
}

console.log("\nface grids and patterns\n");
{
  const g = madosFaceGrid("nn/ss", 2, 2);
  check("rows read from the top of the face down", g[0][1] === "snap" && g[1][1] === "snap" && g[0][0] === "socket");
  check("a one-letter face fills every cell", madosFaceGrid("t", 3, 4).flat().every((j) => j === "twist"));
  check("a small pattern repeats over a bigger face", madosFaceGrid("n.", 4, 1).map((r) => r[0]).join() === "snap,plain,snap,plain");
  check("pattern round trip", madosFacePattern(madosFaceGrid("nh./s.d", 3, 2)) === "nh./s.d");
  check("a uniform face writes one letter", madosFacePattern(madosFaceGrid("ss/ss", 2, 2)) === "s");
  check("junk letters are ignored, empty means sockets", madosFaceGrid("xyz", 1, 1)[0][0] === "socket");
  const p = paintFace("s", [3, 3, 3], "top", 0, 0, 1, 1, "snap");
  const t = madosFaceGrid(p, 3, 3);
  check("painting a rectangle marks just those cells", t[0][0] === "snap" && t[1][1] === "snap" && t[2][2] === "socket" && t[2][0] === "socket", p);
}

console.log("\nthe orientation rule (checked against the official MADOS-20BA)\n");
{
  // Python reference (scratch mados_place.py, the version proven against
  // 20BA and 20AA): on every face, cell (0,0) keeps the asset as is or turns
  // it, and neighbours alternate. Recorded from that script's face rotations.
  const want = { top: [0, 1], bottom: [1, 0], front: [0, 1], back: [1, 0], right: [1, 0], left: [0, 1] };
  for (const f of MADOS_FACE_NAMES) {
    const q00 = madosQuarterTurn(f, 0, 0), q10 = madosQuarterTurn(f, 1, 0), q11 = madosQuarterTurn(f, 1, 1);
    check(`${f}: neighbours alternate, diagonals match`, q00 !== q10 && q00 === q11);
    check(`${f}: cell (0,0) turn matches the reference`, q00 === want[f][0], `got ${q00}`);
  }
  const p = madosCellPoint([2, 3, 4], "back", 1, 2);
  check("a cell's joint sits on the face, in the cell's middle", p[0] === 15 && p[1] === 30 && p[2] === 25, p.join());
}

console.log("\nspec, tally, print face\n");
{
  const s = madosSpec({ size: [0, 99, "3"], strength: 12, copies: 0 });
  check("sizes clamp to 1..30 cells", s.size.join() === "1,30,3");
  check("strength clamps, copies floor at 1", s.strength === 9 && s.copies === 1);
  check("20 mm block: 24 sockets", madosTally({ size: [2, 2, 2] }).socket === 24);
  check("joint count = surface cells", madosJoints({ size: [3, 2, 1] }).length === 2 * (6 + 3 + 2));
  check("twist block assets: core + socket + one twist file", madosAssets({ size: [2, 2, 2], faces: { front: "t" }, strength: 1 }).join() === "mados-core.stl,mados-socket.stl,mados-twist-1.stl");
  check("a solid block needs no core", !madosAssets({ size: [2, 2, 2], core: "solid" }).includes("mados-core.stl"));
  check("core modules: one per 20 mm group that fits", madosModules({ size: [5, 2, 4] }).length === 4 && madosModules({ size: [1, 6, 6] }).length === 0);
  check("males on the bottom: prints on another face", madosPrintFace({ size: [10, 2, 2], faces: { bottom: "n" } }) !== "bottom");
  check("...the biggest free one", madosPrintFace({ size: [10, 2, 1], faces: { bottom: "n" } }) === "top");
  check("males everywhere: no face can go down", madosPrintFace({ size: [1, 1, 1], faces: Object.fromEntries(MADOS_FACE_NAMES.map((f) => [f, "n"])) }) === null);
}

console.log("\nbuilder code: write it, read it back\n");
{
  const S = madosSpec({ size: [4, 2, 3], faces: { front: "t", top: "nn../ss..", left: "." }, strength: 5, core: "solid", copies: 3 });
  const code = blockCode(S);
  const back = parseBlockCode(code);
  check("round trip keeps the size", back.size.join() === "4,2,3");
  check("round trip keeps every face", MADOS_FACE_NAMES.every((f) => back.faces[f] === S.faces[f]), JSON.stringify(back.faces));
  check("round trip keeps strength, core, copies", back.strength === 5 && back.core === "solid" && back.copies === 3);
  check("the code credits MADOS and its licence", /MADOS 3D/.test(code) && /CC0/.test(code) && /mados3d\.com/.test(code));
  check("sizes and strength are dials", /const cellsX = 4;\s+\/\/ \[1:30\]/.test(code) && /const strength = 5;\s+\/\/ \[0:9\]/.test(code));
  check("other code is not a builder model", parseBlockCode("return cube(10);") === null);
  check("the code evaluates to a shape", !!new Function(...Object.keys(dsl), code)(...Object.values(dsl))?.__brepscript);
  check("name says size and joints", blockName(S) === "MADOS 40x20x30 block (snap fit, twist)", blockName(S));
  check("/mados, ?mados=1 and #mados open it; /m/mados does not",
    isMadosUrl({ pathname: "/mados" }) && isMadosUrl({ search: "?mados=1" }) && isMadosUrl({ hash: "#mados" }) && !isMadosUrl({ pathname: "/m/mados" }));
  check("every preset is a valid spec", PRESETS.every((p) => madosSpec(p).size.join() === p.size.map((n) => Math.max(1, n)).join()));
}

console.log("\nreal builds (mesh lane, official joint shapes)\n");
{
  const plain = { size: [2, 2, 2], strength: 3, print: "asis", core: "solid" };
  register(plain);
  let t0 = Date.now();
  const a = await measure(madosBlock(plain));
  const sec = (Date.now() - t0) / 1000;
  check("20 mm block builds in the mesh lane", a.engine === "mesh" || a.engine === "split", a.engine);
  check("20 mm block: 20 x 20 x 20", near(a.hi[0] - a.lo[0], 20) && near(a.hi[1] - a.lo[1], 20) && near(a.hi[2] - a.lo[2], 20), `${a.lo} .. ${a.hi}`);
  // 8000 - edge chamfers (12 edges x 20 x 0.4^2/2) - 24 sockets x 46.37
  const expect = 8000 - 12 * 20 * 0.08 - 24 * 46.371;
  check("its volume is the cube less 24 sockets and the chamfers", Math.abs(a.vol - expect) < 6, `${a.vol.toFixed(1)} vs ${expect.toFixed(1)}`);
  check("...in a few seconds", sec < 20, `${sec.toFixed(1)} s`);

  const light = { ...plain, core: "light" };
  register(light);
  const L = await measure(madosBlock(light));
  // the official MADOS-20BA (20 mm plain block) is 3127.8 mm3
  check("light 20 mm block weighs what the official 20BA does", Math.abs(L.vol - 3127.8) < 15, `${L.vol.toFixed(1)} mm3`);
  const plainTop = { ...light, faces: { top: "." } };
  register(plainTop);
  const P = await measure(madosBlock(plainTop));
  check("a plain face keeps solid under it", P.vol > L.vol + 150, `${P.vol.toFixed(0)} vs ${L.vol.toFixed(0)}`);

  const tw = { size: [2, 2, 2], faces: { front: "t" }, strength: 1, print: "asis", core: "solid" };
  register(tw);
  const T = await measure(madosBlock(tw));
  check("twist joints stand 3.6 proud of the front", near(T.hi[1] - T.lo[1], 23.6), `${(T.hi[1] - T.lo[1]).toFixed(2)}`);

  const down = { size: [3, 1, 1], faces: { bottom: "n" }, strength: 3, core: "solid" };
  register(down);
  const D = await measure(madosBlock(down));
  check("auto print face: the block stands on z = 0 with its snaps up", near(D.lo[2], 0) && near(D.hi[2], 13.6), `${D.lo[2].toFixed(2)} .. ${D.hi[2].toFixed(2)}`);

  const many = { size: [1, 1, 1], strength: 3, copies: 3, core: "solid" };
  register(many);
  const C = await measure(madosBlock(many));
  check("three copies in a row", near(C.hi[0] - C.lo[0], 3 * 10 + 2 * 6), `${(C.hi[0] - C.lo[0]).toFixed(2)}`);
}

console.log("\nkits: put together, or laid out on the bed\n");
{
  check("every kit's code reads back as that kit", KITS.every((k) => parseKitCode(kitCode(k, { onBed: 1 }))?.kit?.id === k.id && parseKitCode(kitCode(k)).onBed === 0));
  check("a block model is not a kit", parseKitCode(blockCode(madosSpec({}))) === null);
  check("parts list counts copies", madosKitCount({ parts: KITS.find((k) => k.id === "table").parts }).map((p) => p.count).join() === "1,4");
  check("blocks that mate sit an even number of cells apart", KITS.every((k) => k.parts.every((p) => p.at.every((a) => a.every((v) => v % 2 === 0) || p.size.includes(1)))));
  const pair = KITS.find((k) => k.id === "pair");
  for (const n of madosKitAssets({ parts: pair.parts, strength: 1 })) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS)));
  const run = (onBed) => new Function(...Object.keys(dsl), kitCode(pair, { onBed }))(...Object.values(dsl));
  const T = await measure(run(0)), Bd = await measure(run(1));
  check("put together: the twist block's joints sit inside the block's sockets", T.solids === 2 && near(T.hi[1] - T.lo[1], 40) && near(T.hi[2] - T.lo[2], 20), `${T.lo} .. ${T.hi}`);
  check("on the bed: side by side, all on z = 0, nothing hanging down", Bd.solids === 2 && near(Bd.lo[2], 0) && Bd.hi[0] - Bd.lo[0] > 40, `${Bd.lo} .. ${Bd.hi}`);
}

console.log("\nassembly page: layout and order form\n");
{
  const table = KITS.find((k) => k.id === "table");
  const L = madosKitLayout({ parts: table.parts, strength: 1 });
  check("layout: one entry per copy, in build order", L.length === 5 && L[0].name === "table top" && L.slice(1).every((e) => e.name === "leg"));
  check("layout: legs stand where they go", L[2].together.join() === "80,0,0" && L[0].together.join() === "0,0,50");
  // every piece on the plate: inside the bed width, none overlapping
  const boxes = L.map((e) => {
    const s = e.spec.size.map((n) => n * 10), pts = [];
    for (const x of [0, s[0]]) for (const y of [0, s[1]]) for (const z of [0, s[2]]) pts.push([0, 1, 2].map((a) => e.bed.matrix[a][0] * x + e.bed.matrix[a][1] * y + e.bed.matrix[a][2] * z + e.bed.offset[a]));
    return { lo: [0, 1, 2].map((a) => Math.min(...pts.map((p) => p[a]))), hi: [0, 1, 2].map((a) => Math.max(...pts.map((p) => p[a]))) };
  });
  const apart = boxes.every((a, i) => boxes.every((b, j) => i >= j || [0, 1].some((k) => a.hi[k] <= b.lo[k] + 1e-6 || b.hi[k] <= a.lo[k] + 1e-6)));
  check("on the plate: pieces sit on z = 0, apart, within 220 mm", apart && boxes.every((b) => Math.abs(b.lo[2]) < 1e-6 && b.hi[0] <= 220.01), JSON.stringify(boxes.map((b) => b.lo.concat(b.hi).map(Math.round))));
  const o = orderRows(table, [99000, 5000], { kits: 3, density: 1.24, costPerKg: 20 });
  check("order: quantities times kits", o.rows[0].qty === 3 && o.rows[1].qty === 12 && o.pieces === 15);
  check("order: grams from volume and density", Math.abs(o.rows[0].grams - 122.76) < 0.01 && Math.abs(o.grams - (3 * 122.76 + 12 * 6.2)) < 0.01);
  check("order: unknown volumes leave totals open", orderRows(table, [], {}).grams === null);
  check("order text lists every part", /3 x table top/.test(orderText(table, o)) && /12 x leg/.test(orderText(table, o)));
  check("soup volume of a unit cube", Math.abs(soupVolume(new Float32Array([0,0,0, 1,1,0, 1,0,0, 0,0,0, 0,1,0, 1,1,0, 0,0,1, 1,0,1, 1,1,1, 0,0,1, 1,1,1, 0,1,1, 0,0,0, 1,0,0, 1,0,1, 0,0,0, 1,0,1, 0,0,1, 0,1,0, 1,1,1, 1,1,0, 0,1,0, 0,1,1, 1,1,1, 0,0,0, 0,1,1, 0,1,0, 0,0,0, 0,0,1, 0,1,1, 1,0,0, 1,1,0, 1,1,1, 1,0,0, 1,1,1, 1,0,1])) - 1) < 1e-9);
  check("lettering: a socket block reads 20S on its front", madosLabelText({ size: [2, 2, 2] }) === "20S" && madosLabelFace({ size: [2, 2, 2] }) === "front");
  check("lettering: twist strength 1 reads 20T1", madosLabelText({ size: [2, 2, 2], faces: { top: "t" }, strength: 1 }) === "20T1");
  check("lettering skips a face with males", madosLabelFace({ size: [2, 2, 2], faces: { front: "t" } }) === "right");
  check("lettering: own code, or none", madosLabelText({ label: "20ba" }) === "20BA" && madosLabelText({ label: "" }) === "");
  check("lettering needs a 20 x 20 face", madosLabelFace({ size: [1, 1, 1] }) === null);
  const leaveOrder = (id) => { const L = madosKitLayout({ parts: KITS.find((k) => k.id === id).parts, strength: 1 }); return takeApartOrder(L.map((e) => ({ lo: e.together, hi: e.together.map((v, a) => v + e.spec.size[a] * 10) }))).map((x) => `${L[x.i].name}:${x.dir.join("")}`); };
  check("table comes apart top first, lifted straight up", leaveOrder("table")[0] === "table top:001", leaveOrder("table").join());
  check("corner: the arm slides out sideways first, then the post lifts", leaveOrder("corner").slice(0, 2).join() === "arm:100,post:001", leaveOrder("corner").join());

  // the studio's "build your own"
  const tableCubes = groupCubes(STARTERS[0].groups);
  const P = madosAutoPieces(tableCubes);
  check("auto pick: the stacked table is one plate and four legs", P.length === 5 && P[0].size.join() === "5,5,1" && P.slice(1).every((p) => p.size.join() === "1,1,2"), JSON.stringify(P.map((p) => p.size)));
  const TK = madosPiecesKit(P, { strength: 1, joint: "twist" });
  const leg = TK.parts.find((p) => p.size.join() === "2,2,4"), top = TK.parts.find((p) => p.size.join() === "10,10,2");
  check("auto pick: legs carry twist on top, the plate is all sockets", leg?.faces.top === "t" && Object.keys(leg.faces).length === 1 && Object.keys(top?.faces || { x: 1 }).length === 0 && leg.at.length === 4);
  check("auto pick: a plate gets a solid core, a leg a light one", top.core === "solid" && leg.core === "light");
  check("auto pick: every piece's corner is on an even cell", TK.parts.every((p) => p.at.every((a) => a.every((v) => v % 2 === 0))));
  const shelf = STARTERS.find((s) => s.id === "shelf");
  const SP = madosAutoPieces(groupCubes(shelf.groups), { groups: shelf.groups });
  check("auto pick keeps a placed part whole (the shelf's 80 mm posts)", SP.filter((p) => p.size.join() === "1,1,4").length === 2, JSON.stringify(SP.map((p) => p.size)));
  const SK = madosPiecesKit(SP, {});
  const shelfBoard = SK.parts.find((p) => p.size.join() === "6,2,2");
  check("side joins: the left post pushes males into the shelf, the shelf into the right post", /t/.test(SK.parts.find((p) => p.size.join() === "2,2,8" && p.faces.right)?.faces.right || "") && /t/.test(shelfBoard?.faces.right || ""), JSON.stringify(SK.parts.map((p) => [p.size.join(), p.faces])));
  const split = madosAutoPieces(tableCubes, { single: ["0,0,0", "0,0,1"] });
  check("a split leg stays two 20 mm blocks", split.filter((p) => p.size.join() === "1,1,1").length === 2 && split.length === 6);
  const SO = madosPiecesKit(P.map((p, i) => (i < 2 ? { ...p, role: "sockets" } : p)), {});
  check("two 'sockets only' pieces that touch are flagged", SO.warnings.some((w) => /nothing holds/.test(w.text)));
  const MO = madosPiecesKit(P.map((p, i) => (i === 0 ? { ...p, role: "males" } : p)), { joint: "snap" });
  check("'males on every join' moves the joints onto the plate", MO.parts.find((p) => p.size.join() === "10,10,2").faces.bottom?.includes("n") && MO.parts.find((p) => p.size.join() === "2,2,4").faces.top === undefined);
  check("a bed shorter than a beam splits it", madosAutoPieces(groupCubes([{ lo: [0, 0, 0], size: [10, 1, 1] }]), { bed: [120, 120] }).length === 2);
  check("turning a stamp: quarter turn, then stood up", stampSize([5, 1, 1], 1).join() === "1,5,1" && stampSize([5, 1, 1], 2).join() === "1,1,5");
  // the prebuilt kits the studio opens on
  for (const [file, kit] of [["sampler", SAMPLER_KIT], ["table", KITS.find((k) => k.id === "table")]]) {
    const f = new URL(`../viewer/mados/kits/${file}.mdsz`, import.meta.url);
    if (!existsSync(f)) { check(`${file}.mdsz exists (node tools/mados-prebuild.mjs)`, false); continue; }
    const { head, parts } = parseKitFile(gunzipSync(readFileSync(f)));
    const want = kit.parts.map((p) => p.name);
    const sizesOk = parts.every((m, k) => {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < m.verts.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.verts[i + a]); hi[a] = Math.max(hi[a], m.verts[i + a]); }
      const s = kit.parts[k].size.map((n) => n * 10);
      return [0, 1, 2].every((a) => lo[a] > -4 && lo[a] < 0.01 && hi[a] > s[a] - 0.01 && hi[a] < s[a] + 4);
    });
    check(`${file}.mdsz: one mesh per part, sized like the part`, head.parts.length === want.length && parts.every((m, k) => m.name === want[k]) && sizesOk);
  }
}

console.log("\n10 mm grid, odd cells, magnets\n");
{
  const { madosMagnet, MADOS_MAGNETS } = await import("../src/mados.js");
  const { stampsFor, stampCells } = await import("../src/madoskits.js");
  // a part starting on an odd cell turns its joints as the world's cell would
  let same = true;
  for (const f of MADOS_FACE_NAMES) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const F = { top: [0, 1], bottom: [0, 1], front: [0, 2], back: [0, 2], left: [1, 2], right: [1, 2] }[f];
    const odd = [0, 0, 0]; odd[F[0]] = 1;
    if (madosQuarterTurn(f, i, j, odd) !== madosQuarterTurn(f, i + 1, j)) same = false;
  }
  check("odd parity: cell i of a part on an odd cell = cell i+1 of one on an even cell", same);
  check("odd parity: light-core modules start on the world's even cells", madosModules({ size: [5, 2, 2], odd: [1, 0, 0] }).map((m) => m[0]).join() === "1,3");
  check("stamps: 10 mm minis only on the 10 mm grid", !stampsFor(20).some((x) => x.id === "mini") && stampsFor(10).some((x) => x.id === "mini") && stampCells(stampsFor(20)[0], 20).join() === "1,1,1");
  // a 10 mm-grid shelf with a post on an odd cell: parts carry odd and joints still pair up
  const cubes = groupCubes([{ lo: [1, 0, 0], size: [2, 2, 6] }, { lo: [3, 0, 4], size: [6, 2, 2] }]);
  const P10 = madosAutoPieces(cubes, { unit: 10, bed: [256, 256] });
  const K10 = madosPiecesKit(P10, { unit: 10, strength: 1 });
  check("10 mm grid: a post on an odd cell keeps its odd x", K10.parts.some((p) => p.odd?.[0] === 1), JSON.stringify(K10.parts.map((p) => [p.size, p.at, p.odd])));
  check("10 mm grid: the post carries twist males into the beam", K10.parts.some((p) => /t/.test(Object.values(p.faces).join(""))));
  const KM = madosPiecesKit(madosAutoPieces(groupCubes([{ lo: [0, 0, 0], size: [2, 2, 1] }]), {}), { magnets: "feet", magnet: "8x3" });
  check("magnets in the feet: bottom face is magnet pockets", KM.parts[0].faces.bottom === "m" && KM.parts[0].magnet === "8x3", JSON.stringify(KM.parts[0]));
  check("magnet sizes: 6x2 default, all fit a 10 mm cell's 5.4 mm plug", madosMagnet("nope").id === "6x2" && MADOS_MAGNETS.every((m) => m.d + 0.2 <= 8.4 && m.h + 0.2 <= 3.4));
  const code = kitCode({ label: "t", parts: [{ name: "p", size: [2, 2, 2], faces: { bottom: "m" }, odd: [1, 0, 0], magnet: "8x2", at: [[0, 0, 0]] }] }, { strength: 1 });
  check("kit code keeps odd and magnet", /odd: \[1, 0, 0\]/.test(code) && /magnet: "8x2"/.test(code));
  // real builds
  const plainS = { size: [2, 2, 2], faces: { bottom: "." }, core: "solid" };
  const magS = { size: [2, 2, 2], faces: { bottom: "m" }, magnet: "6x3", core: "solid" };
  register(plainS); register(magS);
  const a = await measure(madosBlock(plainS)), b = await measure(madosBlock(magS));
  const want = 4 * Math.PI * 3.1 * 3.1 * 3.2;
  check("magnet block builds: 4 pockets take ~4 x pi 3.1^2 x 3.2 mm3", near(a.vol - b.vol, want, want * 0.08), `${(a.vol - b.vol).toFixed(1)} vs ${want.toFixed(1)}`);
  const oddS = { size: [3, 2, 2], odd: [1, 0, 0], faces: { top: "t" }, strength: 1 };
  register(oddS);
  const o = await measure(madosBlock(oddS));
  check("odd-cell block builds with a light core", o.vol > 3000 && o.vol < 3 * 2 * 2 * 1000, `${o.vol.toFixed(0)} mm3`);
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

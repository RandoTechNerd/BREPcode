// Flat pack (src/flatpack.js, lab: Developer mode): a box printed as a flat
// net, outside face down, and folded up. What matters and is checked here:
// the net is one body lying on the bed, the folded box is the size asked for,
// folded parts do not run into each other (so the corners really close), and
// each click-in system does what it says.

import { readFileSync } from "node:fs";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { flatPackSeamLock, flatPackDovetail, flatPack, flatPackSpec, flatPackPlaced, flatPackParts, flatPackStations, flatPackFootprint, FLATPACK_CLICKS, FLATPACK_CLOSURES, FLATPACK_SHAPES } from "../src/flatpack.js";
import { MADOS } from "../src/mados.js";
import { FAMILY_ID, isFlatPackUrl, withoutFlatPackFlag, isFlatPackCode } from "../viewer/flatpack.js";
import { FAMILIES } from "../src/catalog/index.js";
import { familyCode, resolveParams } from "../src/catalog/schema.js";
import { matchRequest } from "../src/catalog/match.js";
import { LAB } from "../viewer/devmode.js";
import { findParams as parseParams } from "../viewer/params.js";

let pass = 0, fail = 0;
const check = (label, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS  ${label}`); } else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t;

const ASSETS = new URL("../viewer/mados/", import.meta.url);
for (const n of ["mados-socket.stl", "mados-snap-1.stl", "mados-halfsnap-1.stl"]) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS)));

async function measure(shape) {
  const out = await build(shape);
  const v = [...toSTL(out, "s").matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => m.slice(1).map(Number));
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of v) for (let a = 0; a < 3; a++) { if (p[a] < lo[a]) lo[a] = p[a]; if (p[a] > hi[a]) hi[a] = p[a]; }
  let vol = 0;
  for (let i = 0; i < v.length; i += 3) {
    const [a, b, c] = [v[i], v[i + 1], v[i + 2]];
    vol += (a[0] * (b[1] * c[2] - c[1] * b[2]) - a[1] * (b[0] * c[2] - c[0] * b[2]) + a[2] * (b[0] * c[1] - c[0] * b[1])) / 6;
  }
  return { lo, hi, size: [0, 1, 2].map((a) => (v.length ? hi[a] - lo[a] : 0)), vol: Math.abs(vol), engine: out.engine, solids: out.solids.length };
}
const overlap = async (a, b) => (await measure(dsl.intersection(a, b))).vol;

console.log("\nthe spec\n");
{
  const s = flatPackSpec({});
  check("bare call is a thin-walled keyhole box", s.click === "keyhole" && s.wall === 1.6 && s.width === 80 && s.depth === 60 && s.height === 40 && !s.folded);
  check("an unknown corner system falls back to keyhole", flatPackSpec({ click: "velcro" }).click === "keyhole");
  check("the lid clips shut inside unless told otherwise", flatPackSpec({ lid: true }).closure === "inside" && flatPackSpec({ closure: "velcro" }).closure === "inside" && FLATPACK_CLOSURES.map((c) => c.id).join() === "inside,outside,mados,none");
  const m = flatPackSpec({ click: "mados", width: 83, depth: 57, height: 44, wall: 2 });
  check("MADOS rounds to the 10 mm grid and uses a one-cell wall", m.width === 80 && m.depth === 60 && m.height === 40 && m.wall === MADOS.cell, JSON.stringify(m));
  check("a wall is never thinner than the skin plus two layers", flatPackSpec({ wall: 0.5, skin: 0.8 }).wall >= 1.6);
  check("eight corner systems, keyhole first, MADOS among them", FLATPACK_CLICKS.map((c) => c.id).join() === "keyhole,loop,dimple,dovetail,barb,snap,plain,mados");
  check("seven shapes, the box first", FLATPACK_SHAPES.map((x) => x.id).join() === "box,tray,lantern,divider,gem,block,cube" && s.shape === "box" && flatPackSpec({ shape: "blob" }).shape === "box");
  check("only the box takes a lid", flatPackSpec({ shape: "tray", lid: true }).lid === false && flatPackSpec({ shape: "lantern", lid: true }).lid === false && flatPackSpec({ lid: true }).lid === true);
  const sl = flatPackSpec({ shape: "lantern", click: "mados", sides: 5, pattern: "zebra" });
  check("a sleeve stays thin-walled, with 4, 6 or 8 sides and a known pattern", sl.wall === 1.6 && sl.click === "keyhole" && sl.sides === 4 && sl.pattern === "plain" && flatPackSpec({ sides: 7 }).sides === 6 && flatPackSpec({ sides: 12 }).sides === 8);
  const st = flatPackStations({ height: 40, click: "dovetail" });
  check("corner fingers alternate, long walls first, dovetails spaced apart", st.length >= 2 && st[0].long && !st[1].long && st.every((x, i) => i === 0 || near(x.a - st[i - 1].b, 3.8, 1e-6)) && flatPackStations({ height: 40, click: "plain" }).every((x, i, all) => i === 0 || near(x.a, all[i - 1].b, 1e-6)));
  check("fingers stay clear of the floor and the rim", st[0].a > s.wall && st[st.length - 1].b < s.rise);
}

console.log("\nfinger systems: flat net and folded box\n");
for (const click of ["keyhole", "loop", "dovetail", "snap", "plain"]) {
  for (const [w, d, h, wall] of [[40, 40, 25, 1.6], [80, 60, 40, 2.4], [160, 120, 70, 3]]) {
    const o = { width: w, depth: d, height: h, wall, click }, tag = `${click} ${w}x${d}x${h}`;
    const flat = await measure(flatPack(o));
    const [fx, fy] = flatPackFootprint(o);
    check(`${tag}: the net is one body, built exact`, flat.solids === 1 && flat.engine === "exact", `${flat.solids} solids, ${flat.engine}`);
    check(`${tag}: the net lies on the bed, one wall thick (clicking fingers 1.2 proud, split dovetails 2, loops 2.5, keyhole posts 3.4)`, near(flat.lo[2], 0) && near(flat.hi[2], wall + ({ plain: 0, dovetail: 2, loop: 2.5, keyhole: 3.4 }[click] ?? 1.2)), `z ${flat.lo[2]}..${flat.hi[2]}`);
    check(`${tag}: the net is the size the footprint says`, near(flat.size[0], fx, 0.1) && near(flat.size[1], fy, 0.1), `${flat.size.slice(0, 2)} vs ${[fx, fy]}`);
    const up = await measure(flatPack({ ...o, folded: true }));
    check(`${tag}: folded it is the box asked for`, up.solids === 5 && near(up.size[0], w, 0.1) && near(up.size[1], d, 0.1) && near(up.size[2], h, 0.1), `${up.solids} parts, ${up.size}`);
    if (w === 80) {
      const P = flatPackPlaced({ ...o, folded: true });
      let worst = 0, sum = 0;
      for (const p of P) sum += (await measure(p.shape)).vol;
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
      check(`${tag}: folded parts do not run into each other`, worst < 0.5, `${worst.toFixed(2)} mm3`);
      check(`${tag}: nothing is added or lost between flat and folded but the hinge skins`, flat.vol >= sum - 1 && flat.vol - sum < 40, `${flat.vol.toFixed(0)} vs ${sum.toFixed(0)}`);
    }
  }
}

console.log("\nkeyholes and latch loops (the corners that held on the printed test plates)\n");
for (const click of ["keyhole", "loop"]) {
  for (const o of [{ width: 80, depth: 60, height: 40, click }, { width: 60, depth: 45, height: 30, lid: true, click }, { width: 80, depth: 60, height: 60, wall: 3, click }]) {
    const tag = `${click} ${o.width}x${o.depth}x${o.height}`, P = flatPackPlaced({ ...o, folded: true }), pick = (id) => P.find((p) => p.id === id).shape;
    const st = flatPackStations(o);
    check(`${tag}: a catch at the top of every corner, all on the side walls, clear of floor and rim`, st[st.length - 1].kind !== "slide" && st.every((x) => !x.long) && st[0].a > flatPackSpec(o).wall && st[st.length - 1].b < flatPackSpec(o).rise, st.map((x) => x.kind).join());
    check(`${tag}: seated, the corner is clear`, (await overlap(pick("front"), pick("right"))) < 0.01);
    const back = await overlap(pick("front"), dsl.translate([0.8, 0, 0], pick("right")));
    check(`${tag}: the last wall cannot swing back out`, back > 0.1, `${back.toFixed(3)} mm3`);
    const away = await overlap(dsl.translate([0, -0.8, 0], pick("front")), pick("right"));
    check(`${tag}: the first wall cannot fall away either`, away > 1, `${away.toFixed(3)} mm3`);
  }
}

console.log("\nthe dovetails\n");
for (const wall of [1.6, 2.4]) {
  const o = { width: 80, depth: 60, height: 40, wall, folded: true };
  const pick = (click, id) => flatPackPlaced({ ...o, click }).find((p) => p.id === id).shape;
  // pull the front wall straight out of the corner: a sliding dovetail holds it, a plain finger lets go
  const pulled = async (click) => overlap(dsl.translate([0, -0.6, 0], pick(click, "front")), pick(click, "right"));
  const held = await pulled("dovetail"), loose = await pulled("plain");
  check(`wall ${wall}: the side walls' dovetails hold the long wall in`, held > 0.01 && loose < 0.005, `dovetail ${held.toFixed(3)}, plain ${loose.toFixed(3)} mm3`);
  // push the side wall on: the long walls' split dovetails have to squeeze their barbs through the mouth
  const D = flatPackDovetail({ ...o, click: "dovetail" });
  const midway = await overlap(pick("dovetail", "front"), dsl.translate([D.under + 0.35, 0, 0], pick("dovetail", "right")));   // the barbs level with the mouth
  check(`wall ${wall}: the long walls' dovetails click in`, midway > 0.3, `${midway.toFixed(3)} mm3 on the way in`);
  // seated, nothing binds: every flank has air, so a real print slides together
  const seated = await overlap(pick("dovetail", "front"), pick("dovetail", "right"));
  let rub = 0;
  for (const d of [[0, 0, 0.15], [0, 0, -0.15], [0.15, 0, 0], [0, -0.15, 0]]) rub = Math.max(rub, await overlap(dsl.translate(d, pick("dovetail", "front")), pick("dovetail", "right")));
  check(`wall ${wall}: seated, the corner has 0.15 mm of air every way`, seated < 0.001 && rub < 0.001, `${seated.toFixed(4)} seated, ${rub.toFixed(4)} mm3 nudged`);
  check(`wall ${wall}: each barb overlaps its lip by a line width, on prongs that can bend that far`, D.grip >= 0.35 && 1.5 * D.grip * D.prong / (D.reach * D.reach) <= 0.0151, JSON.stringify(D));
  const vf = async (click) => (await measure(flatPackParts({ ...o, folded: false, click }).walls.find((w) => w.id === "front").shape)).vol;
  check(`wall ${wall}: the prongs are cut free by slits`, (await vf("dovetail")) < (await vf("plain")) - 5);
}

console.log("\nthe spring barbs\n");
for (const wall of [1.6, 2.4]) {
  const o = { width: 80, depth: 60, height: 40, wall, click: "barb" };
  const flat = await measure(flatPack(o));
  check(`wall ${wall}: the barbed net is one body, built exact`, flat.solids === 1 && flat.engine === "exact", `${flat.solids} solids, ${flat.engine}`);
  const P = flatPackPlaced({ ...o, folded: true }), get = (id) => P.find((p) => p.id === id).shape;
  let worst = 0;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
  check(`wall ${wall}: seated, the barbs sit free behind the mouth`, worst < 0.02, `${worst.toFixed(3)} mm3`);
  // the mouth level with the middle of a barb: finger length less the barb's radius
  const reach = wall - 0.4 - 0.2, midway = await overlap(get("front"), dsl.translate([reach - Math.min(1, reach / 2), 0, 0], get("right")));
  check(`wall ${wall}: the barbs have to squeeze through the mouth`, midway > 0.02, `${midway.toFixed(3)} mm3 on the way in`);
  const vf = async (click) => (await measure(flatPackParts({ ...o, click }).walls.find((w) => w.id === "front").shape)).vol;
  check(`wall ${wall}: the prongs are cut free by slits`, (await vf("barb")) < (await vf("plain")) - 10);
}

console.log("\nthe snap\n");
{
  const o = { width: 80, depth: 60, height: 40, wall: 2.4 };
  const snap = flatPackParts({ ...o, click: "snap" }), plain = flatPackParts({ ...o, click: "plain" });
  const vs = async (P, id) => (await measure(P.walls.find((w) => w.id === id).shape)).vol;
  check("snap: the long walls' fingers carry ridges", (await vs(snap, "front")) > (await vs(plain, "front")) + 0.5);
  check("snap: the side walls' pockets are undercut and slit", (await vs(snap, "right")) < (await vs(plain, "right")) - 5);
  check("grip 0 is the plain fit", flatPackSpec({ click: "snap", grip: 0 }).grip === 0 && flatPackSpec({ click: "plain", grip: 0.3 }).grip === 0);
  // a ridge has to pass a lip: half way in, a snap finger overlaps its pocket; a plain one never does
  const P = flatPackPlaced({ ...o, click: "snap", folded: true });
  const front = P.find((p) => p.id === "front").shape, right = P.find((p) => p.id === "right").shape;
  const midway = await overlap(front, dsl.translate([1.4, 0, 0], right));
  check("snap: the ridge meets the lip on the way in", midway > 0.15, `${midway.toFixed(3)} mm3`);
}

console.log("\nMADOS joints\n");
for (const joint of ["snap", "halfsnap"]) {
  const o = { width: 80, depth: 60, height: 40, click: "mados", joint }, tag = `mados ${joint}`;
  const flat = await measure(flatPack(o));
  check(`${tag}: the net is one body, 10 mm thick, on the bed`, flat.solids === 1 && near(flat.lo[2], 0) && near(flat.hi[2], 10, 0.1), `${flat.solids} solids, z ${flat.lo[2]}..${flat.hi[2]}`);
  const up = await measure(flatPack({ ...o, folded: true }));
  check(`${tag}: folded it is the box asked for`, up.solids === 5 && near(up.size[0], 80, 0.1) && near(up.size[1], 60, 0.1), `${up.size}`);
  const P = flatPackPlaced({ ...o, folded: true });
  const get = (id) => P.find((p) => p.id === id).shape;
  let worst = 0;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
  check(`${tag}: the males sit in the sockets (only the joint's own grip overlaps)`, worst < 3, `${worst.toFixed(2)} mm3`);
  // the control: against a side wall with no sockets the same males have nowhere to go
  const s = flatPackSpec(o);
  const solidSide = dsl.translate([s.width / 2 - 10, -s.depth / 2, s.skin], dsl.cube([10, s.depth, s.rise]));
  const blocked = await overlap(get("front"), solidSide);
  check(`${tag}: ...and they are really there`, blocked > 40, `${blocked.toFixed(1)} mm3 into a solid wall`);
}

console.log("\nthe hinged lid\n");
for (const click of ["keyhole", "loop", "dovetail", "snap", "plain", "mados"]) {
  const o = { width: 80, depth: 60, height: 40, click, lid: true }, tag = `${click} + lid`;
  const s = flatPackSpec(o);
  const flat = await measure(flatPack(o)), bare = await measure(flatPack({ ...o, lid: false }));
  const [fx, fy] = flatPackFootprint(o);
  check(`${tag}: still one body on the bed`, flat.solids === 1 && near(flat.lo[2], 0) && flat.engine === (click === "mados" ? "mesh" : "exact"), `${flat.solids} solids, ${flat.engine}`);
  check(`${tag}: the net grows by the lid, off the back wall`, near(flat.size[1], fy, 0.8) && flat.hi[1] > bare.hi[1] + s.depth - 3 && near(flat.lo[1], bare.lo[1], 0.5) && near(flat.size[0], fx, 0.2), `${flat.size.slice(0, 2)} vs ${[fx, fy]}`);
  const shut = await measure(flatPack({ ...o, folded: true }));
  const tall = click === "mados" ? 40 + 2 * s.skin : 40;
  check(`${tag}: shut, it is the box asked for`, shut.solids === 6 && near(shut.size[0], 80, 0.1) && near(shut.size[1], 60, 0.1) && near(shut.size[2], tall, 0.1), `${shut.solids} parts, ${shut.size}`);
  const lidOf = (deg) => { const P = flatPackPlaced({ ...o, folded: true, lidOpen: deg }); return { lid: P.find((p) => p.id === "lid").shape, rest: P.filter((p) => p.id !== "lid") }; };
  const worstAt = async (deg) => { const { lid, rest } = lidOf(deg); let w = 0; for (const p of rest) w = Math.max(w, await overlap(lid, p.shape)); return w; };
  check(`${tag}: shut, the lid touches nothing it should not`, (await worstAt(0)) < 0.05, `${(await worstAt(0)).toFixed(3)} mm3`);
  check(`${tag}: it swings clear of the walls`, (await worstAt(40)) < 0.05 && (await worstAt(12)) < 0.05);
  const click2 = await worstAt(2);
  check(`${tag}: the last few degrees are the click`, click2 > 0.5 && click2 < 30, `${click2.toFixed(2)} mm3 at 2 degrees`);
  const open = await measure(flatPack({ ...o, folded: true, lidOpen: 90 }));
  check(`${tag}: open, it stands up off the back wall`, open.size[2] > tall + s.depth - 4, `${open.size[2]}`);
}
{
  const s = flatPackSpec({ click: "mados", lid: true, height: 20 });
  check("MADOS with a lid needs three cells of height", s.height === 30);
  check("a lid takes its skin out of the wall height", near(flatPackSpec({ height: 40, lid: true }).rise, 39.2) && near(flatPackSpec({ height: 40 }).rise, 39.6));
  check("the lid's catch is deeper than a folded wall can wander", flatPackSpec({ wall: 1.6 }).catchGrip >= 0.59 && flatPackSpec({ wall: 1.2 }).catchGrip >= 0.39 && flatPackSpec({ wall: 1.2 }).catchGrip <= 1.2 - 0.4 - 0.3 && flatPackSpec({ wall: 5 }).catchGrip < flatPackSpec({ wall: 2.4 }).catchGrip);
  check("a small box gets a smaller dovetail grip, never a prong bent past 1.5 %", [40, 60, 120, 220].every((width) => { const D = flatPackDovetail({ width, click: "dovetail" }); return D.grip >= 0.15 && 1.5 * D.grip * D.prong / (D.reach * D.reach) <= 0.0151; }));
  check("lidOpen is held to 0..180", flatPackSpec({ lidOpen: 400 }).lidOpen === 180 && flatPackSpec({ lidOpen: -5 }).lidOpen === 0);
}

console.log("\nhow the lid stays shut\n");
{
  const base = { width: 80, depth: 60, height: 40, lid: true };
  const vols = {};
  for (const closure of ["inside", "outside", "mados", "none"]) {
    const o = { ...base, closure }, tag = `closure ${closure}`;
    const flat = await measure(flatPack(o));
    check(`${tag}: one body on the bed`, flat.solids === 1 && near(flat.lo[2], 0) && flat.engine === (closure === "mados" ? "mesh" : "exact"), `${flat.solids} solids, ${flat.engine}`);
    const [, fy] = flatPackFootprint(o);
    check(`${tag}: the net is as long as the footprint says`, near(flat.size[1], fy, 0.8), `${flat.size[1]} vs ${fy}`);
    const P = flatPackPlaced({ ...o, folded: true });
    let worst = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
    check(`${tag}: shut, nothing runs into anything`, worst < 0.5, `${worst.toFixed(2)} mm3`);
    check(`${tag}: ${closure === "outside" ? "has" : "has no"} flap`, P.some((p) => p.id === "flap") === (closure === "outside"));
    const Q = flatPackPlaced({ ...o, folded: true, lidOpen: 2 }), front = Q.find((p) => p.id === "front").shape;
    let near2 = 0;
    for (const p of Q) if (p.id === "lid" || p.id === "flap") near2 += await overlap(p.shape, front);
    vols[closure] = { click: near2, lid: (await measure(flatPackParts(o).lid)).vol, front: (await measure(flatPackParts(o).walls.find((w) => w.id === "front").shape)).vol, len: flat.size[1] };
  }
  check("inside: ribs click on the last degrees; none: nothing to click", vols.inside.click > 0.5 && vols.none.click < 0.01, `${vols.inside.click.toFixed(2)} / ${vols.none.click.toFixed(3)}`);
  check("outside: the flap's ridge clicks onto the front wall, and the net is longer by the flap", vols.outside.click > 0.1 && vols.outside.len > vols.none.len + 8, `${vols.outside.click.toFixed(2)} mm3, ${vols.outside.len} vs ${vols.none.len}`);
  check("outside: no thumb notch (the flap is the pull), a groove instead", vols.outside.front > vols.none.front + 20);
  check("mados: a male under the lid and a socket block on the front wall", vols.mados.lid > vols.none.lid + 20 && vols.mados.front > vols.none.front + 300, `lid +${(vols.mados.lid - vols.none.lid).toFixed(0)}, front +${(vols.mados.front - vols.none.front).toFixed(0)} mm3`);
  const tight = { ...base, click: "mados", depth: 30 }, lidVol = async (closure) => (await measure(flatPackParts({ ...tight, closure }).lid)).vol;
  check("mados: a box with no room for the socket block gets the inside clip instead", near(await lidVol("mados"), await lidVol("inside"), 0.01));
  const chunky = await measure(flatPack({ ...base, click: "mados", closure: "mados" }));
  check("MADOS corners with a MADOS closure builds", chunky.solids === 1 && chunky.engine === "mesh");
}

console.log("\nthe other shapes\n");
{
  const o = { shape: "tray", width: 70, depth: 50, height: 22 };
  const tray = flatPackParts(o), boxy = flatPackParts({ ...o, shape: "box" });
  const fv = async (P) => (await measure(P.walls.find((w) => w.id === "front").shape)).vol;
  check("tray: open, with a dip in the front wall", tray.lid === null && (await fv(tray)) < (await fv(boxy)) - 100, `${(await fv(tray)).toFixed(0)} vs ${(await fv(boxy)).toFixed(0)}`);
  const flat = await measure(flatPack(o)), up = await measure(flatPack({ ...o, folded: true }));
  check("tray: one body flat, five parts folded, the size asked for", flat.solids === 1 && flat.engine === "exact" && up.solids === 5 && near(up.size[0], 70, 0.1) && near(up.size[1], 50, 0.1) && near(up.size[2], 22, 0.1), `${up.size}`);
}
for (const [name, o, n] of [["lantern, 4 sides", { shape: "lantern", width: 40, height: 70 }, 4], ["lantern, 6 sides", { shape: "lantern", width: 40, height: 60, sides: 6 }, 6],
  ["lantern, 8 sides", { shape: "lantern", width: 44, height: 50, sides: 8 }, 8], ["drawer divider", { shape: "divider", width: 50, depth: 35, height: 25 }, 4]]) {
  const flat = await measure(flatPack(o)), [fx, fy] = flatPackFootprint(o);
  check(`${name}: prints as one strip, on the bed, built exact`, flat.solids === 1 && flat.engine === "exact" && near(flat.lo[2], 0) && flat.size[2] < 1.6 + 2.6, `${flat.solids} solids, ${flat.engine}, z ${flat.size[2]}`);
  check(`${name}: the strip is the size the footprint says`, near(flat.size[0], fx, 0.6) && near(flat.size[1], fy, 0.01), `${flat.size.slice(0, 2)} vs ${[fx, fy]}`);
  const up = await measure(flatPack({ ...o, folded: true }));
  const acrossX = o.shape === "divider" ? o.width : n === 6 ? o.width / Math.cos(Math.PI / 6) : o.width;   // a hexagon stands corner to corner along x
  const fl = o.shape === "lantern" ? 1 : 0;      // a lantern has a floor, which stands a skin below the panels
  check(`${name}: folded, ${n} panels and the tab${fl ? " and the floor" : ""}, the size asked for`, up.solids === n + 1 + fl && near(up.size[2], o.height + fl * 0.4, 0.01) && near(up.size[0], acrossX, 1.2), `${up.solids} parts, ${up.size}`);
  const P = flatPackPlaced({ ...o, folded: true });
  let worst = 0;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
  check(`${name}: folded, nothing runs into anything`, worst < 0.02, `${worst.toFixed(3)} mm3`);
  // the tab lies behind the first panel (which runs along x); pulled back out through the seam, its groove catches the ridge
  const pulled = await overlap(P[0].shape, dsl.translate([-1.2, 0, 0], P.find((p) => p.id === "tab").shape));
  check(`${name}: the tab is clicked on, not just tucked in`, pulled > 0.3, `${pulled.toFixed(2)} mm3`);
  // locked, not detented: however far the seam is pulled the barbs are still against the posts, and the roof stops the tab lifting
  const tab = P.find((p) => p.id === "tab").shape;
  let least = Infinity;
  for (const d of [0.4, 0.8, 1.6, 2.4]) least = Math.min(least, await overlap(P[0].shape, dsl.translate([-d, 0, 0], tab)));
  check(`${name}: pulled any distance, the barbs stay hooked behind the posts`, least > 0.3, `${least.toFixed(2)} mm3 at the least`);
  const lifted = await overlap(P[0].shape, dsl.translate([0, -0.6, 0], tab)), slack = await overlap(P[0].shape, dsl.translate([-0.05, -0.15, 0], tab));
  check(`${name}: the roofs hold the tab down, with air to slide in`, lifted > 0.5 && slack < 0.001, `${lifted.toFixed(2)} mm3 lifted, ${slack.toFixed(4)} nudged`);
  const K = flatPackSeamLock(o);
  // the prong as a cantilever: strain to squeeze through, and the pull never works a barb off (moment arm against friction and rake)
  const strain = 1.5 * K.grip * K.prong / (K.reach * K.reach), arm = K.prong / 2 + (K.mouth - K.neck) + K.grip / 2;
  check(`${name}: the prongs bend through without creasing, and a pull cannot work them off`, K.grip >= 0.4 && strain <= 0.0151 && 1.5 * arm / K.reach < 0.1 + K.rake / (K.peak - K.neck), `strain ${(100 * strain).toFixed(2)} %, unhook ${(1.5 * arm / K.reach).toFixed(3)} of the pull`);
}
{
  const o = { shape: "lantern", width: 40, height: 70 };
  const vol = async (pattern) => (await measure(flatPack({ ...o, pattern }))).vol;
  const plain = await vol("plain"), slats = await vol("slats"), windows = await vol("windows");
  check("lantern: slats and windows thin the panels", slats < plain - 500 && windows < slats - 500, `${plain.toFixed(0)} / ${slats.toFixed(0)} / ${windows.toFixed(0)}`);
  // thinned, never opened: the skin alone is the whole strip's footprint times its thickness
  const [fx, fy] = flatPackFootprint(o);
  check("lantern: the outside stays unbroken (the skin is left)", windows > fx * fy * 0.4 * 0.98);
}

console.log("\nthe lab wiring\n");
{
  const html = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  const fam = FAMILIES.find((x) => x.id === FAMILY_ID);
  check("the catalog has the Flat pack box", !!fam && fam.category === "storage");
  const src = familyCode(fam, resolveParams(fam).values);
  const P = parseParams(src), by = (n) => P.find((p) => p.name === n);
  check("the catalog model is flatPack code", isFlatPackCode(src) && !isFlatPackCode("cube(10)"));
  check("its sizes are dials", ["width", "depth", "height", "wall", "skin"].every((n) => by(n)), P.map((p) => p.name).join(", "));
  check("click, lid, closure and view are choices", ["click", "lid", "view", "closure"].every((n) => by(n)?.kind === "choice") && by("click").choices.join() === "keyhole,loop,dimple,dovetail,barb,snap,plain,mados" && by("closure").choices.join() === "inside,outside,mados,none", JSON.stringify(by("click")));
  check("the shape is the first dial, with seven choices", P[0].name === "shape" && P[0].choices.join() === "box,tray,lantern,divider,gem,cube,block" && by("sides") && by("pattern")?.kind === "choice", P[0].name);
  check("it starts flat, thin-walled and keyholed, with a hinged lid clipped inside", by("view").value === "flat" && by("lid").value === "hinged" && by("wall").value === 1.6 && by("click").value === "keyhole" && by("closure").value === "inside");
  const [fx, fy] = flatPackFootprint({ width: by("width").value, depth: by("depth").value, height: by("height").value, lid: true });
  check("as it comes it fits a 180 mm bed", fx <= 180 && fy <= 180, `${fx} x ${fy}`);
  for (const ask of ["a flat pack box 80 x 60 x 40", "make me an origami box", "a box that prints flat and folds up", "a flat pack lantern", "foldable drawer separator", "flat pack change tray"]) {
    check(`"${ask}" reaches it`, matchRequest(ask)?.family?.id === FAMILY_ID, matchRequest(ask)?.family?.id);
  }
  check("Developer mode lists it", LAB.some((l) => l.id === "flat-pack"));
  check("/flat-pack and /origami open it", isFlatPackUrl({ pathname: "/flat-pack" }) && isFlatPackUrl({ pathname: "/origami/" }) && isFlatPackUrl({ pathname: "/brep/flat-pack/index.html" }));
  check("?flatpack=1, ?origami=1 and #flat-pack open it", isFlatPackUrl({ search: "?flatpack=1" }) && isFlatPackUrl({ search: "?a=2&origami=1" }) && isFlatPackUrl({ hash: "#flat-pack" }) && isFlatPackUrl({ hash: "#origami" }));
  check("?flatpack=10 and /m/origami are not it", !isFlatPackUrl({ search: "?flatpack=10" }) && !isFlatPackUrl({ pathname: "/m/origami" }) && !isFlatPackUrl({ pathname: "/m/flat-pack/" }) && !isFlatPackUrl({ pathname: "/origami-crane" }));
  check("the flag comes off the address", withoutFlatPackFlag("https://brepcode.com/brep/index.html?flatpack=1&x=2") === "/brep/index.html?x=2" && withoutFlatPackFlag("https://brepcode.com/brep/index.html#origami") === "/brep/index.html");
  const site = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
  check("the site build makes both folders", /for \(const dir of \["flat-pack", "origami"\]\)/.test(site) && /bounce\(dir, "flatpack=1"/.test(site));
  check("the page looks for the address at start", /flatPackRequested\(\)\) \{/.test(html) && /openFlatPack\(\{ fromAddress: true \}\)/.test(html));
  check("the Toolbox row is a lab control", /<button id="flatpack-row" data-lab /.test(html));
  check("its code loads only on click", /import\("\.\/flatpack\.js"\)/.test(html) && !/^\s*import .*from "\.\/flatpack\.js"/m.test(html));
  check("flatPack models fetch the MADOS joints", /mados\(Block\|Part\|Kit\|Hinge\)\|flatPack/.test(html));
  check("a theme change keeps Developer mode's class", !/documentElement\.className\s*=/.test(html));
  {
    const { flatPackCardRows } = await import("../viewer/flatpack.js");
    const names = (v) => flatPackCardRows(v).map((r) => r.name).join(" ");
    check("the options card asks a box for its lid and corners", names({ shape: "box", lid: "hinged", click: "keyhole" }) === "shape width depth height lid closure click keyhole view");
    check("no lid, no closure; no keyhole, no post", names({ shape: "box", lid: "none", click: "loop" }) === "shape width depth height lid click view");
    check("a cube has one size, a net and two joints", names({ shape: "cube", click: "keyhole" }) === "shape width lid net click keyhole view" && flatPackCardRows({ shape: "cube" }).find((r) => r.name === "click").options.map((o) => o[0]).join() === "keyhole,dimple");
    check("a lantern has sides and a pattern, a gem sides and a taper", names({ shape: "lantern" }) === "shape width height sides base pattern view" && names({ shape: "gem" }) === "shape width height sides base taper view");
    check("a MADOS block has a net, a lid post and a snap strength", names({ shape: "block" }) === "shape net keyhole strength view");
    const fam = (await import("../src/catalog/index.js")).FAMILIES.find((f) => f.id === FAMILY_ID);
    check("every button on the card is a real choice of the dial", ["box", "tray", "lantern", "divider", "gem", "cube", "block"].every((shape) => flatPackCardRows({ shape, click: "keyhole", lid: "hinged" }).every((r) => fam.params[r.name] && (r.kind === "dial" || r.options.every(([v]) => (fam.params[r.name].choices ? fam.params[r.name].choices.includes(v) : v >= fam.params[r.name].min && v <= fam.params[r.name].max)))))) ;
    check("the card comes up with any flat pack placed", html.includes(".test(newCode)) showFlatPackCard();"));
  }
  {
    // a floor in a lantern and a gem, a cube with no lid, a fold-up MADOS block
    for (const n of ["mados-snap-3.stl"]) dsl.registerImport(n, readFileSync(new URL(n.slice(6), ASSETS)));
    const { flatPackCubeParts, FLATPACK_NETS } = await import("../src/flatpack.js");
    check("a lantern and a gem get a floor unless told open; a divider never", flatPackSpec({ shape: "lantern" }).floor && flatPackSpec({ shape: "gem" }).floor && !flatPackSpec({ shape: "gem", base: "open" }).floor && !flatPackSpec({ shape: "divider" }).floor);
    const open = flatPackPlaced({ shape: "lantern", width: 40, height: 70, base: "open", folded: true });
    check("open at the bottom: no floor part", !open.some((p) => p.id === "floor") && open.length === 5);
    const sq = flatPackPlaced({ shape: "gem", width: 60, height: 30, sides: 4, taper: 30, folded: true }), fl = sq.find((p) => p.id === "floor");
    let hit = 0; for (const p of sq) if (p !== fl) hit = Math.max(hit, await overlap(p.shape, fl.shape));
    check("a squat, steep gem: the floor clears every facet and the seam loops", hit < 0.02, `${hit.toFixed(3)} mm3`);
    check("a cube takes no lid; a box's lid is its own", flatPackSpec({ shape: "cube", lid: false }).open && !flatPackSpec({ shape: "cube" }).open && !flatPackSpec({ shape: "cube", lid: true }).open && !flatPackSpec({ lid: false }).open);
    for (const net of FLATPACK_NETS) {
      const C = flatPackCubeParts(flatPackSpec({ shape: "cube", width: 30, net: net.id, lid: false }));
      check(`open cube, ${net.id} net: five faces, every wall held`, C.faces.length === 5 && C.loose === 0 && C.catches.length >= 3, `${C.faces.length} faces, ${C.catches.length} catches, ${C.loose} loose`);
    }
    const oc = { shape: "cube", width: 30, lid: false }, of = await measure(flatPack(oc)), ou = flatPackPlaced({ ...oc, folded: true }), om = await measure(dsl.union(...ou.map((p) => p.shape)));
    let ow = 0; for (let i = 0; i < ou.length; i++) for (let j = i + 1; j < ou.length; j++) ow = Math.max(ow, await overlap(ou[i].shape, ou[j].shape));
    check("open cube: one body flat, an open box folded, nothing runs into anything", of.solids === 1 && near(om.size[0], 30, 0.1) && near(om.size[2], 30, 0.1) && ow < 0.02, `${of.solids} solids, ${om.size}, ${ow.toFixed(3)}`);
    const bs = flatPackSpec({ shape: "block", width: 77, wall: 3, click: "mados" });
    check("a MADOS block is a 20 mm cube with keyholes, whatever is asked", bs.block && bs.width === 20 && bs.height === 20 && bs.wall === 1.6 && bs.click === "keyhole");
    for (const o of [{ shape: "block" }, { shape: "block", keyStyle: "slim", strength: 3, net: "t" }]) {
      const bf = await measure(flatPack(o)), bp = flatPackPlaced({ ...o, folded: true }), bu = await measure(dsl.union(...bp.map((p) => p.shape)));
      let bw = 0; for (let i = 0; i < bp.length; i++) for (let j = i + 1; j < bp.length; j++) bw = Math.max(bw, await overlap(bp[i].shape, bp[j].shape));
      const C = flatPackCubeParts(flatPackSpec(o));
      check(`MADOS block${o.net ? ", T net, slim posts" : ""}: the net and a loose lid, on the bed`, bf.solids === 2 && near(bf.lo[2], 0), `${bf.solids} solids`);
      check(`MADOS block${o.net ? ", T net, slim posts" : ""}: folded, 20 mm with the snaps standing on the lid, four posts into the lid, nothing collides`, near(bu.size[0], 20, 0.1) && near(bu.size[1], 20, 0.1) && near(bu.size[2], 23.6, 0.3) && C.catches.length === 4 && C.catches.every((c) => bp[c.pocket].id === "lid") && bw < 0.02, `${bu.size}, ${C.catches.length} catches, ${bw.toFixed(3)} mm3`);
    }
  }
  check("the site build ships it", /"flatpack\.js"/.test(readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8")));
}

// ---------------------------------------------------------------- cube nets, gem, dimples
{
  const { FLATPACK_NETS, FLATPACK_KEY_STYLES, flatPackCubeParts } = await import("../src/flatpack.js");
  check("six cube nets, four keyhole styles", FLATPACK_NETS.length === 6 && FLATPACK_KEY_STYLES.map((x) => x.id).join() === "taller,slim,slit,slit-long");
  check("a cube is one size and takes keyholes or dimples", (() => { const s = flatPackSpec({ shape: "cube", width: 30, depth: 99, click: "barb" }), d = flatPackSpec({ shape: "cube", click: "dimple", net: "nope" }); return s.depth === 30 && s.height === 30 && s.click === "keyhole" && d.click === "dimple" && d.net === "cross"; })());
  for (const net of FLATPACK_NETS) {
    const o = { shape: "cube", net: net.id, width: 24, click: net.id === "s" ? "dimple" : "keyhole", keyStyle: net.id === "t" ? "slim" : net.id === "l" ? "slit" : "taller" };
    const C = flatPackCubeParts(flatPackSpec(o)), flat = await measure(flatPack(o)), [fx, fy] = flatPackFootprint(o);
    check(`cube, ${net.id} net: one body on the bed, the size the footprint says`, flat.solids === 1 && near(flat.lo[2], 0) && near(flat.size[0], fx, 0.3) && near(flat.size[1], fy, 0.3), `${flat.solids} solids, ${flat.size} vs ${[fx, fy]}`);
    check(`cube, ${net.id} net: every face is held by a catch`, C.loose === 0 && C.catches.length >= 3, `${C.catches.length} catches, ${C.loose} loose`);
    const up = await measure(dsl.union(...C.faces.map((F) => F.folded)));
    check(`cube, ${net.id} net: folds to a ${o.width} mm cube`, up.size.every((x) => near(x, o.width, 0.02)), `${up.size}`);
    let worst = 0;
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) worst = Math.max(worst, await overlap(C.faces[i].folded, C.faces[j].folded));
    check(`cube, ${net.id} net: folded, nothing runs into anything`, worst < 0.02, `${worst.toFixed(3)} mm3`);
  }
  for (const [name, o, across] of [["gem, 6 sides", { shape: "gem", width: 60, height: 50, sides: 6 }, 60 / Math.cos(Math.PI / 6)], ["gem, 8 sides", { shape: "gem", width: 60, height: 45, sides: 8, taper: 25 }, 60]]) {
    const flat = await measure(flatPack(o)), [fx, fy] = flatPackFootprint(o);
    check(`${name}: prints as one fan, on the bed`, flat.solids === 1 && near(flat.lo[2], 0) && flat.size[2] < 1.6 + 2.6 && near(flat.size[0], fx, 3) && near(flat.size[1], fy, 4), `${flat.solids} solids, ${flat.size} vs ${[fx, fy]}`);
    const P = flatPackPlaced({ ...o, folded: true }), up = await measure(dsl.union(...P.map((p) => p.shape)));
    check(`${name}: folded, the width and height asked for`, P.length === o.sides + 2 && near(up.size[0], across, 1.5) && near(up.size[2], o.height, 0.8), `${up.size}`);
    let worst = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
    check(`${name}: folded, nothing runs into anything`, worst < 0.02, `${worst.toFixed(3)} mm3`);
  }
  {
    const o = { width: 60, depth: 45, height: 30, lid: true, click: "dimple" }, flat = await measure(flatPack(o));
    check("dimple corners: the box is one body on the bed", flat.solids === 1 && near(flat.lo[2], 0), `${flat.solids} solids`);
    const P = flatPackPlaced({ ...o, folded: true });
    let worst = 0;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
    check("dimple corners: folded, only the mounds touch their holes' rims", worst < 0.6, `${worst.toFixed(3)} mm3`);
  }
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

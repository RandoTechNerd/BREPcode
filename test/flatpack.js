// Flat pack (src/flatpack.js, lab: Developer mode): a box printed as a flat
// net, outside face down, and folded up. What matters and is checked here:
// the net is one body lying on the bed, the folded box is the size asked for,
// folded parts do not run into each other (so the corners really close), and
// each click-in system does what it says.

import { readFileSync } from "node:fs";
import * as dsl from "../src/dsl.js";
import { build, toSTL } from "../index.js";
import { flatPackDovetail, flatPack, flatPackSpec, flatPackPlaced, flatPackParts, flatPackStations, flatPackFootprint, FLATPACK_CLICKS, FLATPACK_CLOSURES, FLATPACK_SHAPES } from "../src/flatpack.js";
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
  check("bare call is a thin-walled dovetail box", s.click === "dovetail" && s.wall === 1.6 && s.width === 80 && s.depth === 60 && s.height === 40 && !s.folded);
  check("an unknown corner system falls back to dovetail", flatPackSpec({ click: "velcro" }).click === "dovetail");
  check("the lid clips shut inside unless told otherwise", flatPackSpec({ lid: true }).closure === "inside" && flatPackSpec({ closure: "velcro" }).closure === "inside" && FLATPACK_CLOSURES.map((c) => c.id).join() === "inside,outside,mados,none");
  const m = flatPackSpec({ click: "mados", width: 83, depth: 57, height: 44, wall: 2 });
  check("MADOS rounds to the 10 mm grid and uses a one-cell wall", m.width === 80 && m.depth === 60 && m.height === 40 && m.wall === MADOS.cell, JSON.stringify(m));
  check("a wall is never thinner than the skin plus two layers", flatPackSpec({ wall: 0.5, skin: 0.8 }).wall >= 1.6);
  check("five corner systems, dovetail first, MADOS among them", FLATPACK_CLICKS.map((c) => c.id).join() === "dovetail,barb,snap,plain,mados");
  check("four shapes, the box first", FLATPACK_SHAPES.map((x) => x.id).join() === "box,tray,lantern,divider" && s.shape === "box" && flatPackSpec({ shape: "blob" }).shape === "box");
  check("only the box takes a lid", flatPackSpec({ shape: "tray", lid: true }).lid === false && flatPackSpec({ shape: "lantern", lid: true }).lid === false && flatPackSpec({ lid: true }).lid === true);
  const sl = flatPackSpec({ shape: "lantern", click: "mados", sides: 5, pattern: "zebra" });
  check("a sleeve stays thin-walled, with 4, 6 or 8 sides and a known pattern", sl.wall === 1.6 && sl.click === "dovetail" && sl.sides === 4 && sl.pattern === "plain" && flatPackSpec({ sides: 7 }).sides === 6 && flatPackSpec({ sides: 12 }).sides === 8);
  const st = flatPackStations({ height: 40 });
  check("corner fingers alternate, long walls first, dovetails spaced apart", st.length >= 2 && st[0].long && !st[1].long && st.every((x, i) => i === 0 || near(x.a - st[i - 1].b, 3.8, 1e-6)) && flatPackStations({ height: 40, click: "plain" }).every((x, i, all) => i === 0 || near(x.a, all[i - 1].b, 1e-6)));
  check("fingers stay clear of the floor and the rim", st[0].a > s.wall && st[st.length - 1].b < s.rise);
}

console.log("\nfinger systems: flat net and folded box\n");
for (const click of ["dovetail", "snap", "plain"]) {
  for (const [w, d, h, wall] of [[40, 40, 25, 1.6], [80, 60, 40, 2.4], [160, 120, 70, 3]]) {
    const o = { width: w, depth: d, height: h, wall, click }, tag = `${click} ${w}x${d}x${h}`;
    const flat = await measure(flatPack(o));
    const [fx, fy] = flatPackFootprint(o);
    check(`${tag}: the net is one body, built exact`, flat.solids === 1 && flat.engine === "exact", `${flat.solids} solids, ${flat.engine}`);
    check(`${tag}: the net lies on the bed, one wall thick (clicking fingers 1.2 proud, split dovetails 2)`, near(flat.lo[2], 0) && near(flat.hi[2], wall + (click === "plain" ? 0 : click === "dovetail" ? 2 : 1.2)), `z ${flat.lo[2]}..${flat.hi[2]}`);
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

console.log("\nthe dovetails\n");
for (const wall of [1.6, 2.4]) {
  const o = { width: 80, depth: 60, height: 40, wall, folded: true };
  const pick = (click, id) => flatPackPlaced({ ...o, click }).find((p) => p.id === id).shape;
  // pull the front wall straight out of the corner: a sliding dovetail holds it, a plain finger lets go
  const pulled = async (click) => overlap(dsl.translate([0, -0.6, 0], pick(click, "front")), pick(click, "right"));
  const held = await pulled("dovetail"), loose = await pulled("plain");
  check(`wall ${wall}: the side walls' dovetails hold the long wall in`, held > 0.01 && loose < 0.005, `dovetail ${held.toFixed(3)}, plain ${loose.toFixed(3)} mm3`);
  // push the side wall on: the long walls' split dovetails have to squeeze their barbs through the mouth
  const D = flatPackDovetail(o);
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
for (const click of ["dovetail", "snap", "plain", "mados"]) {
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
  check("a small box gets a smaller dovetail grip, never a prong bent past 1.5 %", [40, 60, 120, 220].every((width) => { const D = flatPackDovetail({ width }); return D.grip >= 0.15 && 1.5 * D.grip * D.prong / (D.reach * D.reach) <= 0.0151; }));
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
  check(`${name}: prints as one strip, on the bed, built exact`, flat.solids === 1 && flat.engine === "exact" && near(flat.lo[2], 0) && flat.size[2] < 1.6 + 0.2 + 0.6 + 0.05, `${flat.solids} solids, ${flat.engine}, z ${flat.size[2]}`);
  check(`${name}: the strip is the size the footprint says`, near(flat.size[0], fx, 0.6) && near(flat.size[1], fy, 0.01), `${flat.size.slice(0, 2)} vs ${[fx, fy]}`);
  const up = await measure(flatPack({ ...o, folded: true }));
  const acrossX = o.shape === "divider" ? o.width : n === 6 ? o.width / Math.cos(Math.PI / 6) : o.width;   // a hexagon stands corner to corner along x
  check(`${name}: folded, ${n} panels and the tab, the size asked for`, up.solids === n + 1 && near(up.size[2], o.height, 0.01) && near(up.size[0], acrossX, 1.2), `${up.solids} parts, ${up.size}`);
  const P = flatPackPlaced({ ...o, folded: true });
  let worst = 0;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) worst = Math.max(worst, await overlap(P[i].shape, P[j].shape));
  check(`${name}: folded, nothing runs into anything`, worst < 0.02, `${worst.toFixed(3)} mm3`);
  // the tab lies behind the first panel (which runs along x); pulled back out through the seam, its groove catches the ridge
  const pulled = await overlap(P[0].shape, dsl.translate([-1.2, 0, 0], P[P.length - 1].shape));
  check(`${name}: the tab is clicked on, not just tucked in`, pulled > 0.3, `${pulled.toFixed(2)} mm3`);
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
  check("click, lid, closure and view are choices", ["click", "lid", "view", "closure"].every((n) => by(n)?.kind === "choice") && by("click").choices.join() === "dovetail,barb,snap,plain,mados" && by("closure").choices.join() === "inside,outside,mados,none", JSON.stringify(by("click")));
  check("the shape is the first dial, with four choices", P[0].name === "shape" && P[0].choices.join() === "box,tray,lantern,divider" && by("sides") && by("pattern")?.kind === "choice", P[0].name);
  check("it starts flat, thin-walled and dovetailed, with a hinged lid clipped inside", by("view").value === "flat" && by("lid").value === "hinged" && by("wall").value === 1.6 && by("click").value === "dovetail" && by("closure").value === "inside");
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
  check("the site build ships it", /"flatpack\.js"/.test(readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8")));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

// Will it print? The things a slicer finds out for you after the file has been
// handed over, measured on the finished triangles before it is.
//
// Every row is a number and a verdict: "pass", "look" (it prints, with support
// or care, or it may be meant) or "fail" (it will not print as it stands).
// Nothing here guesses at intent: three pieces with 0.3 mm between them are a
// print-in-place hinge or a mistake, and the row says what was measured so
// whoever drew it can tell which.
//
// `wasm` is a set-up manifold-3d module (fizzcore.loadManifold()), `weld` is
// fizzcore.weld. No DOM, so test/printcheck.js runs it in Node.

import { soupBounds } from "./assembly.js";
import { overhangs } from "./fizzcore.js";
import { checkJoints } from "./joints.js";

const r1 = (v) => +v.toFixed(1), r2 = (v) => +v.toFixed(2);

export function closedSolid(wasm, weld, soup) {
  try {
    const { verts, tris } = weld(soup, 1e-4);
    const mesh = new wasm.Mesh({ numProp: 3, vertProperties: verts, triVerts: tris });
    mesh.merge();
    const s = new wasm.Manifold(mesh);
    if (s.status && s.status() !== "NoError") return null;
    if (s.isEmpty?.()) return null;
    return s;
  } catch { return null; }
}

export function soupOf(m) {
  const { numProp: P, vertProperties: V, triVerts: T } = m.getMesh();
  const out = new Float32Array(T.length * 3);
  for (let t = 0; t < T.length; t++) for (let k = 0; k < 3; k++) out[t * 3 + k] = V[T[t] * P + k];
  return out;
}

// How much of the part is flat on the bed, and its outline there.
function footprint(soup, z0, tol = 0.05) {
  let area = 0;
  const mn = [Infinity, Infinity], mx = [-Infinity, -Infinity];
  for (let t = 0; t < soup.length; t += 9) {
    if (soup[t + 2] > z0 + tol || soup[t + 5] > z0 + tol || soup[t + 8] > z0 + tol) continue;
    area += Math.abs((soup[t + 3] - soup[t]) * (soup[t + 7] - soup[t + 1]) - (soup[t + 6] - soup[t]) * (soup[t + 4] - soup[t + 1])) / 2;
    for (let v = 0; v < 9; v += 3) for (let k = 0; k < 2; k++) { mn[k] = Math.min(mn[k], soup[t + v + k]); mx[k] = Math.max(mx[k], soup[t + v + k]); }
  }
  return { area, w: area ? mx[0] - mn[0] : 0, d: area ? mx[1] - mn[1] : 0 };
}

// One thing on the bed. `soups` is its solids (one, or several that touch: a
// part in two colours). Returns { label, size, verdict, pieces, checks }.
export async function checkOne(wasm, weld, { label, count = 1, soups }, { bed = [256, 256, 256], minGap = 0.25 } = {}) {
  const checks = [];
  const row = (what, verdict, detail, extra = {}) => checks.push({ check: what, verdict, detail, ...extra });
  const all = new Float32Array(soups.reduce((n, s) => n + s.length, 0));
  { let o = 0; for (const s of soups) { all.set(s, o); o += s.length; } }
  const [mn, mx] = soupBounds(all), size = mn.map((v, k) => mx[k] - v), z0 = mn[2];

  // closed solids
  const solids = soups.map((s) => closedSolid(wasm, weld, s));
  const open = solids.filter((s) => !s).length;
  row("closed solid", open ? "fail" : "pass", open ? `${open} of ${soups.length} solids ${open === 1 ? "is" : "are"} not a closed surface: the slicer has to guess what is inside` : "every solid is closed");

  // separate pieces, and the air between them
  // one skin over everything: where two colours meet there is no underside
  let pieces = null, skin = all, joints = null;
  const good = solids.filter(Boolean);
  if (good.length && !open) {
    const joined = good.length > 1 ? wasm.Manifold.union(good) : good[0];
    if (good.length > 1) skin = soupOf(joined);
    const parts = joined.decompose();
    // two colours that share a face come out of the kernel a hair apart: that is one piece
    const group = parts.map((_, i) => i);
    const find = (i) => { while (group[i] !== i) i = group[i]; return i; };
    const box = parts.map((p) => p.boundingBox());
    const near = (a, b, d) => [0, 1, 2].every((k) => a.min[k] - d < b.max[k] && b.min[k] - d < a.max[k]);
    const REACH = 5, gaps = [];
    const many = parts.length > 60;
    if (!many) for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      if (!near(box[i], box[j], REACH)) continue;
      const g = parts[i].minGap(parts[j], REACH);
      if (g < 0.02) group[find(i)] = find(j);
      else if (g < REACH) gaps.push({ i, j, g });
    }
    const sets = new Map();
    parts.forEach((_, i) => { const k = find(i); if (!sets.has(k)) sets.set(k, []); sets.get(k).push(i); });
    const list = [...sets.entries()].map(([k, m]) => {
      const lo = [0, 1, 2].map((a) => Math.min(...m.map((i) => box[i].min[a]))), hi = [0, 1, 2].map((a) => Math.max(...m.map((i) => box[i].max[a])));
      const g = gaps.filter((q) => (find(q.i) === k) !== (find(q.j) === k)).reduce((a, q) => Math.min(a, q.g), Infinity);
      return { size: lo.map((v, a) => r1(hi[a] - v)), at: lo.map((v, a) => r1((v + hi[a]) / 2)), startsAt: r2(lo[2] - z0), gap: g === Infinity ? null : r2(g) };
    }).sort((a, b) => b.size[0] * b.size[1] * b.size[2] - a.size[0] * a.size[1] * a.size[2]);
    const air = list.filter((p) => p.startsAt > 0.05);
    const tight = list.map((p) => p.gap).filter((g) => g != null).sort((a, b) => a - b)[0] ?? null;
    pieces = { count: list.length, narrowestGap: tight, list: list.slice(0, 12) };
    if (list.length === 1) row("pieces", "pass", "one piece");
    else {
      const lost = air.filter((p) => p.gap == null);
      const says = [`${list.length} separate pieces`];
      if (tight != null) says.push(`narrowest gap ${tight} mm`);
      if (tight != null && tight < minGap) says.push(`under ${minGap} mm a printer usually fuses them: open the gap to 0.4 for parts that must move, or join them if they are meant to be one`);
      if (lost.length) says.push(`${lost.length} hang${lost.length === 1 ? "s" : ""} in the air with nothing within 5 mm (first at ${lost[0].at.join(", ")}): join it to the body`);
      else if (air.length) says.push(`${air.length} start${air.length === 1 ? "s" : ""} above the bed (first at ${air[0].startsAt} mm up): needs support, or a shape that reaches down`);
      row("pieces", lost.length ? "fail" : air.length || (tight != null && tight < minGap) || many ? "look" : "pass", says.join("; "), { count: list.length, narrowestGap: tight });
    }
    // pieces that sit round each other are a joint: is it snug, free and locked?
    if (list.length > 1 && !many) {
      const made = [];
      const bodies = [...sets.values()].map((m) => {
        const solid = m.length > 1 ? wasm.Manifold.union(m.map((i) => parts[i])) : parts[m[0]];
        if (m.length > 1) made.push(solid);
        const b = solid.boundingBox();
        return { label: `piece at ${[0, 1, 2].map((k) => r1((b.min[k] + b.max[k]) / 2)).join(", ")}`, solid, soup: soupOf(solid) };
      });
      const j = await checkJoints(bodies, { together: true });
      for (const s of made) s.delete();
      if (j.joints.length) {
        joints = j;
        const worst = j.joints[0], n = j.joints.length;
        row("joints", j.verdict, j.verdict === "pass" ? `${n} moving joint${n === 1 ? "" : "s"}: ${worst.say}`
          : `${n - j.working} of ${n} joint${n === 1 ? "" : "s"} to fix (${worst.a} and ${worst.b}): ${worst.say}`, { list: j.joints.slice(0, 12) });
      }
    }
    for (const p of parts) p.delete();
    if (good.length > 1) joined.delete();
  }
  for (const s of good) s.delete();

  // the bed
  const fits = (Math.max(size[0], size[1]) <= Math.max(bed[0], bed[1]) && Math.min(size[0], size[1]) <= Math.min(bed[0], bed[1])) && size[2] <= bed[2];
  row("fits the bed", fits ? "pass" : "fail", `${size.map(r1).join(" x ")} mm on a ${bed.join(" x ")} mm printer`);

  // what it stands on
  const foot = footprint(all, z0), share = foot.area / Math.max(1e-6, size[0] * size[1]);
  const slim = Math.min(foot.w, foot.d);
  if (foot.area < 1) row("flat on the bed", "fail", "nothing flat touches the bed: it stands on a point, an edge or a curve. Turn it, or give it a flat");
  else if (share < 0.06 || size[2] > 6 * slim) row("flat on the bed", "look", `${r1(foot.area)} mm2 touches the bed, ${r1(foot.w)} x ${r1(foot.d)} mm, under a part ${r1(size[2])} mm tall: it can come loose or wobble. Add a brim or lay it down`);
  else row("flat on the bed", "pass", `${r1(foot.area)} mm2 touches the bed`);

  // undersides that hang past 45 degrees (44, so an exact 45 is allowed)
  const o = overhangs(skin, { maxDeg: 44 });
  let low = Infinity, at = null, big = 0;
  for (const t of o.tris) {
    const k = t * 9, z = Math.min(skin[k + 2], skin[k + 5], skin[k + 8]) - z0;
    low = Math.min(low, z);
    const a = Math.hypot(skin[k + 3] - skin[k], skin[k + 4] - skin[k + 1]) * Math.hypot(skin[k + 6] - skin[k], skin[k + 7] - skin[k + 1]);
    if (a > big) { big = a; at = [0, 1, 2].map((q) => r1((skin[k + q] + skin[k + 3 + q] + skin[k + 6 + q]) / 3 - (q === 2 ? z0 : 0))); }
  }
  if (o.area <= 15) row("overhangs", "pass", o.area < 0.5 ? "none past 45 degrees" : `${r1(o.area)} mm2 past 45 degrees, too little to matter`);
  else row("overhangs", "look", `${Math.round(o.area)} mm2 of underside hangs past 45 degrees, from ${r1(low)} mm up, the largest near ${at.join(", ")}: support, a 45 degree chamfer, or another side down (a short flat span between two walls bridges by itself)`, { area: Math.round(o.area) });

  const verdict = checks.some((c) => c.verdict === "fail") ? "fail" : checks.some((c) => c.verdict === "look") ? "look" : "pass";
  return { part: label, ...(count > 1 ? { count } : {}), verdict, size: size.map(r1), pieces: pieces?.count ?? null, ...(joints ? { joints: { count: joints.joints.length, verdict: joints.verdict, say: checks.find((c) => c.check === "joints").detail } } : {}), ...(pieces?.count > 1 ? { pieceList: pieces.list } : {}), checks };
}

// items: [{ label, count, soups }], each already the way up it prints.
export async function checkPrint(wasm, weld, items, opts = {}) {
  const parts = [];
  for (const it of items) {
    opts.onProgress?.(parts.length, items.length);
    parts.push(await checkOne(wasm, weld, it, opts));
    await new Promise((r) => setTimeout(r, 0));
  }
  const n = (v) => parts.filter((p) => p.verdict === v).length;
  return {
    ok: true, verdict: n("fail") ? "fail" : n("look") ? "look" : "pass", passed: n("pass"), look: n("look"), failed: n("fail"),
    // a part with nothing to say is one line; the rows are for the others
    parts: parts.map((p) => (p.verdict === "pass" ? { part: p.part, ...(p.count ? { count: p.count } : {}), verdict: "pass", size: p.size, pieces: p.pieces, ...(p.joints ? { joints: p.joints } : {}) }
      : { ...p, checks: p.checks.filter((c) => c.verdict !== "pass") })),
    notChecked: "wall thickness, strength (strength_check) and how parts fit each other (check_fit)",
  };
}

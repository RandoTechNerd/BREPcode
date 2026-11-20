// viewer/section.js — the Section view: cut the model with a plane and read
// the cut like a drawing.
//
// Loaded the first time Section view is opened (Toolbox), so nobody who never
// uses it downloads it. The cut itself is the viewer's own sectionView (the
// clip planes and the solid-looking caps Design's cut view uses); this module
// adds what that view never had:
//
//   the outline of the cut, per part, in a colour of its own
//   Lengths  every straight edge of the cut, and each curved run as one arc
//            with its radius ("R5 · 7.85") instead of forty facet lengths
//   Angles   the corner angle between neighbouring edges, on the material side
//   Gaps     between two parts: the clearance across every pair of facing
//            edges (a slot's 0.3, a hook's 0.2 catch play) and the closest
//            approach; crossing outlines are called out as an overlap
//
// It is for snap fits and clips: cut through the clip, zoom in, change a dial,
// and the numbers follow the rebuild. Labels thin themselves out by what fits
// on screen, so zooming in reveals the small ones.
//
// Every number comes from ../src/sectiongeom.js (tested in test/section.js),
// read off the meshes on screen: what you see is what is measured.

import { planeBasis, sectionOf, to3D } from "../src/sectiongeom.js";

const CSS = `
#sec-panel { position: fixed; top: 64px; right: 12px; width: 300px; z-index: 40;
  background: var(--card, #131a2a); color: var(--text, #dfe7f5); border: 1px solid var(--border, #26314a);
  border-radius: 10px; box-shadow: 0 10px 30px rgba(0,0,0,.35); font: 13px system-ui, sans-serif;
  display: flex; flex-direction: column; resize: both; overflow: hidden;
  min-width: 250px; min-height: 150px; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); }
#sec-panel > * { flex: none; }
#sec-panel[hidden] { display: none; }
#sec-panel h3 { margin: 0; padding: 8px 10px 7px; font-size: 14px; color: var(--text, #dfe7f5); font-weight: 650; display: flex; align-items: center; gap: 6px;
  border-bottom: 1px solid var(--border, #26314a); cursor: move; user-select: none; }
#sec-panel h3 small { color: var(--muted, #8ea0c0); font-weight: 500; }
#sec-panel h3 .x { margin-left: auto; border: 0; background: transparent; color: var(--muted, #8ea0c0); font-size: 16px; cursor: pointer; }
#sec-panel .row { display: flex; align-items: center; gap: 6px; padding: 6px 10px 0; }
#sec-panel .row > span:first-child { width: 60px; flex: none; color: var(--muted, #8ea0c0); }
#sec-panel .seg { display: flex; gap: 3px; }
#sec-panel button.b { border: 1px solid var(--border, #26314a); background: transparent; color: var(--text, #dfe7f5);
  border-radius: 6px; padding: 2px 9px; font: inherit; cursor: pointer; }
#sec-panel button.b:hover { background: var(--hover, #1a2334); }
#sec-panel button.b.on { color: var(--accent-soft, #7fb2ff); border-color: var(--accent-soft, #7fb2ff); font-weight: 600; }
#sec-panel input[type=range] { flex: 1; min-width: 0; }
#sec-panel input[type=number] { width: 68px; flex: none; background: var(--input-bg, transparent); color: var(--text, #dfe7f5); border: 1px solid var(--border, #26314a);
  border-radius: 5px; padding: 2px 4px; font: 13px ui-monospace, Consolas, monospace; }
#sec-panel label.t { display: inline-flex; align-items: center; gap: 3px; cursor: pointer; color: var(--text, #dfe7f5); }
#sec-panel .gaps { margin: 8px 10px 0; padding-top: 6px; border-top: 1px solid var(--border, #26314a);
  flex: 1 1 auto; min-height: 0; overflow-y: auto; color: var(--text, #dfe7f5); }
#sec-panel .gaps:empty { display: none; }
#sec-panel .pair { margin-bottom: 6px; line-height: 1.6; }
#sec-panel .pair b { font-weight: 600; }
#sec-panel .chip { display: inline-block; margin: 0 3px 2px 0; padding: 0 6px; border-radius: 9px; cursor: pointer;
  border: 1px solid #e0913a; color: #ffc27a; font: 11px ui-monospace, Consolas, monospace; background: transparent; }
#sec-panel .chip:hover { background: rgba(224,145,58,.18); }
#sec-panel .chip.min { border-color: #ff6a52; color: #ff9a86; }
#sec-panel .warn { color: #ff8a73; }
#sec-panel .note { padding: 7px 10px 9px; color: var(--muted, #8ea0c0); font-size: 12px; }
html.theme-light #sec-panel { box-shadow: 0 12px 40px rgba(40,60,100,.22); }
html.theme-light #sec-panel .chip { color: #8a4a00; border-color: #c9781f; }
html.theme-light #sec-panel .chip.min { color: #a12a14; border-color: #d9482e; }
html.theme-light #sec-panel .warn { color: #b3311a; }
#sec-panel .sw { display: inline-block; width: 9px; height: 9px; border-radius: 2px; vertical-align: -1px; margin-right: 2px; }
#sec-labels { position: fixed; pointer-events: none; z-index: 30; overflow: hidden; }
#sec-labels span { position: absolute; transform: translate(-50%, -50%); white-space: nowrap; padding: 0 4px; border-radius: 4px;
  font: 600 11px ui-monospace, Consolas, monospace; line-height: 16px; }
#sec-labels .len { background: rgba(12,17,28,.86); color: #e8eefb; border: 1px solid rgba(160,190,240,.35); }
#sec-labels .arc { background: rgba(12,17,28,.86); color: #b9f0d2; border: 1px solid rgba(120,220,170,.4); }
#sec-labels .ang { background: rgba(40,30,8,.88); color: #ffd36b; border: 1px solid rgba(255,200,90,.45); }
#sec-labels .gap { background: rgba(60,26,6,.92); color: #ffc27a; border: 1px solid #e0913a; }
#sec-labels .gap.min { color: #ffb0a0; border-color: #ff6a52; }
`;

// outline colours: one per part, bright against both dark and light stages
const PART_COLOURS = [0x38d8ff, 0xff7ad9, 0x9cff6b, 0xffd24a, 0xb48cff, 0xff9a4a];
const fmt = (v) => {
  const a = Math.abs(v);
  return (a >= 100 ? v.toFixed(1) : a >= 10 ? v.toFixed(2) : v.toFixed(2)).replace(/\.?0+$/, (m) => (m.startsWith(".") ? "" : m)) || "0";
};
const fmtDeg = (d) => `${Math.abs(d - Math.round(d)) < 0.05 ? Math.round(d) : d.toFixed(1)}°`;

let cssDone = false;

// host: { THREE, scene, camera, renderer, controls, modelMeshes(), sectionView(spec),
//         onBuilt(fn) -> unsubscribe, setStatus(kind, text) }
export function createSection(host) {
  const { THREE, scene, camera, renderer, controls } = host;
  if (!cssDone) { const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }

  const st = { open: false, axis: "y", at: 0, flip: false, show: { len: true, ang: true, gap: true }, lo: -1, hi: 1 };
  let result = null;          // the last sectionOf(): parts and pairs
  let pl = null;              // its plane (sectiongeom basis)
  let dirty = false, raf = 0, unBuilt = null;
  const lines = new THREE.Group();
  lines.name = "section-lines";
  lines.renderOrder = 1003;

  // ---- the panel
  const panel = document.createElement("div");
  panel.id = "sec-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Section view");
  panel.innerHTML = `
    <h3>Section view <small>beta</small><button type="button" class="x" title="Close (Esc)" aria-label="Close">×</button></h3>
    <div class="row"><span>Cut across</span><div class="seg" role="group" aria-label="Cut across">
      <button type="button" class="b" data-axis="x" title="A cut with X held fixed: seen from the right">X</button>
      <button type="button" class="b" data-axis="y" title="A cut with Y held fixed: seen from the front">Y</button>
      <button type="button" class="b" data-axis="z" title="A cut with Z held fixed: seen from above">Z</button></div>
      <button type="button" class="b" data-act="flip" title="Keep the other half">Flip</button></div>
    <div class="row"><span>Cut at</span><input type="range" data-k="at" step="0.05" aria-label="Where the cut is" />
      <input type="number" data-k="atn" step="0.1" aria-label="Cut position in mm" title="Where the cut is, in mm" /></div>
    <div class="row"><span>Show</span>
      <label class="t" title="Every straight edge's length, and each curve as one arc with its radius"><input type="checkbox" data-show="len" checked /> Lengths</label>
      <label class="t" title="The angle at each corner, measured on the material side"><input type="checkbox" data-show="ang" checked /> Angles</label>
      <label class="t" title="The clearance between two parts across facing edges"><input type="checkbox" data-show="gap" checked /> Gaps</label></div>
    <div class="row"><span></span><button type="button" class="b" data-act="face" title="Turn the view square onto the cut">Face the cut</button>
      <button type="button" class="b" data-act="fit" title="Frame the whole cut">Fit</button></div>
    <div class="gaps"></div>
    <div class="note">Millimetres. Scroll to zoom: labels too small to read hide until you zoom in. Click a gap to zoom to it.</div>`;
  document.body.appendChild(panel);
  const labels = document.createElement("div");
  labels.id = "sec-labels";
  labels.hidden = true;
  document.body.appendChild(labels);
  const $ = (sel) => panel.querySelector(sel);

  // drag the panel by its title
  {
    const h = $("h3");
    h.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const r = panel.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
      const move = (ev) => {
        panel.style.left = `${Math.max(0, Math.min(innerWidth - 60, r.left + ev.clientX - x0))}px`;
        panel.style.top = `${Math.max(0, Math.min(innerHeight - 30, r.top + ev.clientY - y0))}px`;
        panel.style.right = "auto";
      };
      const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    });
  }

  // ---- reading the model
  function meshes() { return host.modelMeshes().filter((m) => m.isMesh && m.visible && m.geometry?.attributes?.position); }
  function modelBox() {
    const b = new THREE.Box3();
    for (const m of meshes()) b.expandByObject(m);
    return b;
  }
  function partsNow() {
    const by = new Map();
    for (const m of meshes()) {
      m.updateMatrixWorld();
      const key = m.userData?.solidName ?? "model";
      if (!by.has(key)) by.set(key, { name: key, meshes: [], colour: m.material?.color?.getHex?.() ?? null });
      by.get(key).meshes.push({ positions: m.geometry.attributes.position.array, index: m.geometry.index?.array ?? null, matrix: m.matrixWorld.elements });
    }
    return [...by.values()];
  }
  const AX = { x: 0, y: 1, z: 2 };
  function setRange(keepAt) {
    const b = modelBox();
    if (b.isEmpty()) { st.lo = -1; st.hi = 1; } else {
      const i = AX[st.axis];
      st.lo = b.min.getComponent(i); st.hi = b.max.getComponent(i);
    }
    if (!keepAt || st.at < st.lo || st.at > st.hi) st.at = (st.lo + st.hi) / 2;
    const r = $('input[data-k="at"]');
    r.min = String(st.lo); r.max = String(st.hi); r.value = String(st.at);
    $('input[data-k="atn"]').value = st.at.toFixed(2);
  }

  // ---- the clip planes, through the viewer's own cut view
  // sectiongeom's plane keeps n . p <= d; three.js keeps distance >= 0
  const clipPlane = new THREE.Plane();
  function applyClip() {
    pl = planeBasis(st.axis, st.at);
    const n = new THREE.Vector3(...pl.n);
    if (!st.flip) clipPlane.set(n.clone().negate(), pl.d);
    else clipPlane.set(n, -pl.d);
    host.sectionView({ intersect: false, planesFor: () => [clipPlane] });
  }
  // the side the view should look from: the half that was cut away
  const lookFrom = () => new THREE.Vector3(...pl.n).multiplyScalar(st.flip ? -1 : 1);

  // ---- computing and drawing the cut
  function recompute() {
    dirty = false;
    applyClip();
    const parts = partsNow();
    const t0 = performance.now();
    result = sectionOf(parts, pl, { maxGap: 3 });
    result.ms = performance.now() - t0;
    // names people can read: Part 1, Part 2 in build order, with their colour
    result.parts.forEach((p) => {
      const i = parts.findIndex((q) => q.name === p.name);
      p.label = parts.length > 1 ? `Part ${i + 1}` : "Model";
      p.colour = PART_COLOURS[i % PART_COLOURS.length];
    });
    drawLines();
    listGaps();
  }
  const P3 = (q, lift = 0) => {
    const p = to3D(pl, q);
    const L = lookFrom();
    return new THREE.Vector3(p[0] + L.x * lift, p[1] + L.y * lift, p[2] + L.z * lift);
  };
  // (u, v) in the plane -> world, lifted toward the viewer by `lift`
  function planeMatrix(lift) {
    const L = lookFrom();
    return new THREE.Matrix4().makeBasis(new THREE.Vector3(...pl.u), new THREE.Vector3(...pl.v), new THREE.Vector3(...pl.n))
      .setPosition(pl.n[0] * pl.d + L.x * lift, pl.n[1] * pl.d + L.y * lift, pl.n[2] * pl.d + L.z * lift);
  }
  // closed loops -> one ShapeGeometry: a loop inside an odd number of others
  // is a hole in the loop that directly holds it
  function fillOf(loops) {
    const closed = loops.filter((L) => L.closed && L.pts.length >= 3);
    if (!closed.length) return null;
    const inPoly = (q, p) => {
      let c = false;
      for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
        if ((q[i][1] > p[1]) !== (q[j][1] > p[1]) && p[0] < ((q[j][0] - q[i][0]) * (p[1] - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c;
      }
      return c;
    };
    const holders = closed.map((L) => closed.filter((M) => M !== L && inPoly(M.pts, L.pts[0])));
    const shapes = new Map();
    closed.forEach((L, i) => { if (holders[i].length % 2 === 0) shapes.set(L, new THREE.Shape(L.pts.map((q) => new THREE.Vector2(q[0], q[1])))); });
    closed.forEach((L, i) => {
      if (holders[i].length % 2 === 0) return;
      // the holder at the deepest level is the one directly round it
      const direct = holders[i].filter((M) => shapes.has(M)).sort((a, b) => holders[closed.indexOf(b)].length - holders[closed.indexOf(a)].length)[0];
      if (direct) shapes.get(direct).holes.push(new THREE.Path(L.pts.map((q) => new THREE.Vector2(q[0], q[1]))));
    });
    try { return new THREE.ShapeGeometry([...shapes.values()]); } catch { return null; }
  }
  function clearLines() {
    for (const c of [...lines.children]) { lines.remove(c); c.geometry.dispose(); c.material.dispose(); }
  }
  function drawLines() {
    clearLines();
    if (!result) return;
    const lift = 0.02;
    for (const p of result.parts) {
      const pts = [];
      for (const L of p.loops) {
        const n = L.pts.length, m = L.closed ? n : n - 1;
        for (let i = 0; i < m; i++) pts.push(P3(L.pts[i], lift), P3(L.pts[(i + 1) % n], lift));
      }
      // the cut face filled in the part's colour: solid reads as solid, and an
      // empty space (a slot, a window, the gap beside a spring arm) stays
      // clear even where a dark wall shows through it from behind
      const fill = fillOf(p.loops);
      if (fill) {
        const mesh = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: p.colour, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(planeMatrix(lift * 0.5));
        mesh.renderOrder = 1002;
        mesh.raycast = () => {};
        lines.add(mesh);
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: p.colour, depthTest: false, transparent: true, opacity: 0.95 }));
      line.renderOrder = 1003;
      line.raycast = () => {};
      lines.add(line);
    }
    if (st.show.gap) {
      const pts = [];
      for (const pr of result.pairs) for (const g of pr.gaps) pts.push(P3(g.a, lift * 2), P3(g.b, lift * 2));
      if (pts.length) {
        const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0xff9a3a, depthTest: false, transparent: true, opacity: 1 }));
        line.renderOrder = 1004;
        line.raycast = () => {};
        lines.add(line);
      }
    }
  }
  function listGaps() {
    const box = $(".gaps");
    if (!result) { box.innerHTML = ""; return; }
    const sw = (c) => `<span class="sw" style="background:#${c.toString(16).padStart(6, "0")}"></span>`;
    const byName = new Map(result.parts.map((p) => [p.name, p]));
    const rows = [];
    for (const [pi, pr] of result.pairs.entries()) {
      const A = byName.get(pr.a), B = byName.get(pr.b);
      // equal gaps (every flank of a thread, both sides of a slot) as one chip with a count
      const groups = new Map();
      for (const [gi, g] of pr.gaps.entries()) {
        const k = fmt(g.d);
        if (!groups.has(k)) groups.set(k, { d: g.d, gi, n: 0 });
        groups.get(k).n++;
      }
      const ds = [...groups.values()].sort((g, h) => g.d - h.d);
      rows.push(`<div class="pair">${sw(A.colour)}<b>${A.label}</b> ↔ ${sw(B.colour)}<b>${B.label}</b>`
        + (pr.overlap ? ` <span class="warn">overlap: the outlines cross</span>` : "")
        + `<br>${ds.map((g, k) => `<button type="button" class="chip${k === 0 ? " min" : ""}" data-gap="${pi}:${g.gi}" title="Zoom to ${g.n > 1 ? `one of these ${g.n} gaps` : "this gap"}">${fmt(g.d)}${g.n > 1 ? ` ×${g.n}` : ""}</button>`).join("")}`
        + (pr.closest ? `<span title="The closest the two outlines come anywhere in this cut">closest ${fmt(pr.closest.d)}</span>` : "")
        + `</div>`);
    }
    const n = result.parts.length;
    box.innerHTML = rows.length ? rows.join("")
      : n > 1 ? `<div class="pair">${n} parts in this cut, none within 3 mm of another.</div>`
        : n === 1 ? `<div class="pair">One part in this cut. Gaps show where two parts meet (a clip in its base, a lid on a box).</div>`
          : `<div class="pair">The cut misses the model: move it with <b>Cut at</b>.</div>`;
  }

  // ---- labels: projected every frame, thinned to what fits
  const v3 = new THREE.Vector3();
  function screen(p, rect) {
    v3.copy(p).project(camera);
    return [rect.left + (v3.x + 1) / 2 * rect.width, rect.top + (1 - v3.y) / 2 * rect.height, v3.z];
  }
  function drawLabels() {
    raf = 0;
    if (!st.open) return;
    raf = requestAnimationFrame(drawLabels);
    if (dirty) recompute();
    const rect = renderer.domElement.getBoundingClientRect();
    Object.assign(labels.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` });
    if (!result) { labels.textContent = ""; return; }
    const off = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    const want = [];
    // a label sits just off the material, along the edge's outside
    const place = (q, out, px) => {
      const a = screen(P3(q), off), b = screen(P3([q[0] + out[0], q[1] + out[1]]), off);
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [a[0] + (dx / l) * px - rect.left, a[1] + (dy / l) * px - rect.top, a[2]];
    };
    const pxLen = (a, b) => { const p = screen(P3(a), off), q = screen(P3(b), off); return Math.hypot(q[0] - p[0], q[1] - p[1]); };
    if (st.show.gap) {
      for (const pr of result.pairs) {
        const min = Math.min(...pr.gaps.map((g) => g.d));
        for (const g of pr.gaps) {
          const s = screen(P3(g.mid), off);
          const along = [g.b[0] - g.a[0], g.b[1] - g.a[1]], l = Math.hypot(...along) || 1;
          // to the side of the gap line, so it does not cover the gap itself
          const side = place(g.mid, [-along[1] / l, along[0] / l], 16);
          want.push({ x: side[0], y: side[1], z: s[2], text: `gap ${fmt(g.d)}`, cls: `gap${g.d === min ? " min" : ""}`, pri: 0 });
        }
      }
    }
    for (const p of result.parts) {
      if (st.show.len) {
        for (const e of p.edges) {
          const px = pxLen(e.a, e.b);
          if (px < 34) continue;
          const at = place(e.mid, e.out, 11);
          want.push({ x: at[0], y: at[1], z: at[2], text: fmt(e.len), cls: "len", pri: 1, px });
        }
        for (const a of p.arcs) {
          const px = pxLen(a.pts[0], a.pts[a.pts.length - 1]) + 10;
          if (px < 30) continue;
          const at = place(a.mid, a.out, 12);
          want.push({ x: at[0], y: at[1], z: at[2], text: a.r ? `R${fmt(a.r)} · ${fmt(a.len)}` : fmt(a.len), cls: "arc", pri: 1, px });
        }
      }
      if (st.show.ang) {
        // an angle label needs room: both neighbouring edges must read
        for (const c of p.corners) {
          const a = screen(P3(c.p), off), b = screen(P3([c.p[0] + c.out[0] * 0.5, c.p[1] + c.out[1] * 0.5]), off);
          if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 6) continue;          // zoomed out: half a mm under 6 px
          const at = place(c.p, c.out, 15);
          want.push({ x: at[0], y: at[1], z: at[2], text: fmtDeg(c.deg), cls: "ang", pri: 2 });
        }
      }
    }
    // priority, then longer edges first; skip any label that would overlap one
    // already placed or fall off the canvas
    want.sort((a, b) => a.pri - b.pri || (b.px ?? 0) - (a.px ?? 0));
    const placed = [];
    const html = [];
    for (const w of want) {
      if (w.z > 1 || w.x < 0 || w.y < 0 || w.x > rect.width || w.y > rect.height) continue;
      const half = w.text.length * 3.6 + 6;
      const r = [w.x - half, w.y - 9, w.x + half, w.y + 9];
      if (placed.some((q) => r[0] < q[2] && q[0] < r[2] && r[1] < q[3] && q[1] < r[3])) continue;
      placed.push(r);
      html.push(`<span class="${w.cls}" style="left:${w.x.toFixed(1)}px;top:${w.y.toFixed(1)}px">${w.text}</span>`);
    }
    const out = html.join("");
    if (labels._last !== out) { labels.innerHTML = out; labels._last = out; }
  }

  // ---- the camera
  function frameOn(center, size) {
    const L = lookFrom();
    // a touch off square, so the cut face reads as a face, not a line drawing
    const up = st.axis === "z" ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const dir = L.clone().normalize();
    const fov = (camera.fov ?? 45) * Math.PI / 180;
    const dist = Math.max(4, size) / 2 / Math.tan(fov / 2) * 1.25;
    camera.up.copy(up);
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.lookAt(center);
    controls.update();
  }
  function cutBox() {
    const b = new THREE.Box2();
    for (const p of result?.parts || []) for (const L of p.loops) for (const q of L.pts) b.expandByPoint(new THREE.Vector2(q[0], q[1]));
    return b;
  }
  function faceCut() {
    if (dirty || !result) recompute();
    const b = cutBox();
    if (b.isEmpty()) { const mb = modelBox(); frameOn(mb.getCenter(new THREE.Vector3()), mb.getSize(new THREE.Vector3()).length()); return; }
    const c = b.getCenter(new THREE.Vector2()), s = b.getSize(new THREE.Vector2());
    frameOn(P3([c.x, c.y]), Math.max(s.x, s.y));
  }
  function zoomToGap(pi, gi) {
    const g = result?.pairs[pi]?.gaps[gi];
    if (!g) return;
    frameOn(P3(g.mid), Math.max(12, g.d * 30));
  }

  // ---- wiring
  panel.addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.classList.contains("x")) { close(); return; }
    if (t.dataset.axis) { st.axis = t.dataset.axis; syncButtons(); setRange(false); dirty = true; faceCutSoon(); return; }
    if (t.dataset.act === "flip") { st.flip = !st.flip; syncButtons(); dirty = true; return; }
    if (t.dataset.act === "face") { faceCut(); return; }
    if (t.dataset.act === "fit") { faceCut(); return; }
    if (t.dataset.gap) { const [pi, gi] = t.dataset.gap.split(":").map(Number); zoomToGap(pi, gi); }
  });
  let faceTimer = 0;
  const faceCutSoon = () => { clearTimeout(faceTimer); faceTimer = setTimeout(faceCut, 30); };
  panel.addEventListener("input", (e) => {
    const k = e.target.dataset.k;
    if (k === "at") { st.at = +e.target.value; $('input[data-k="atn"]').value = st.at.toFixed(2); dirty = true; }
    if (k === "atn" && e.target.value !== "") { st.at = +e.target.value; $('input[data-k="at"]').value = String(st.at); dirty = true; }
    const s = e.target.dataset.show;
    if (s) { st.show[s] = e.target.checked; if (s === "gap") drawLines(); labels._last = null; }
  });
  function syncButtons() {
    for (const b of panel.querySelectorAll("[data-axis]")) b.classList.toggle("on", b.dataset.axis === st.axis);
    $('[data-act="flip"]').classList.toggle("on", st.flip);
  }
  const onKey = (e) => { if (e.key === "Escape" && st.open && !e.target.closest?.("input, textarea, [contenteditable]")) close(); };

  function open() {
    if (st.open) return;
    st.open = true;
    panel.hidden = false; labels.hidden = false;
    // Pin it by its left edge: the resize corner is bottom right, and a panel
    // held by its right edge would grow away from the hand dragging it.
    if (!panel.style.left) {
      const r = panel.getBoundingClientRect();
      panel.style.left = `${Math.max(0, r.left)}px`;
      panel.style.right = "auto";
    }
    scene.add(lines);
    syncButtons();
    setRange(true);
    dirty = true;
    recompute();
    faceCut();
    host.overlaysVisible?.(false);
    // recomputed at once, not on the next frame: a hidden tab runs no frames,
    // and the numbers must follow the rebuild whether or not anyone watches
    unBuilt = host.onBuilt?.(() => { if (!st.open) return; host.overlaysVisible?.(false); setRange(true); recompute(); labels._last = null; });
    addEventListener("keydown", onKey);
    if (!raf) raf = requestAnimationFrame(drawLabels);
    host.setStatus?.("ok", "Section view: drag Cut at to move the cut, scroll to zoom in on the numbers.");
  }
  function close() {
    if (!st.open) return;
    st.open = false;
    panel.hidden = true; labels.hidden = true; labels.innerHTML = ""; labels._last = null;
    cancelAnimationFrame(raf); raf = 0;
    clearLines(); scene.remove(lines);
    host.sectionView(null);
    host.overlaysVisible?.(true);
    unBuilt?.(); unBuilt = null;
    removeEventListener("keydown", onKey);
    camera.up.set(0, 0, 1);
    host.onClose?.();
  }

  return {
    open, close,
    toggle() { if (st.open) close(); else open(); },
    isOpen: () => st.open,
    // scripted use (tests, the console, the AI): set the cut, read the numbers
    set({ axis, at, flip, show } = {}) {
      if (axis && axis !== st.axis) { st.axis = axis; setRange(false); }
      if (at != null) st.at = +at;
      if (flip != null) st.flip = !!flip;
      if (show) Object.assign(st.show, show);
      syncButtons();
      const r = $('input[data-k="at"]'); r.value = String(st.at);
      $('input[data-k="atn"]').value = st.at.toFixed(2);
      for (const c of panel.querySelectorAll("[data-show]")) c.checked = !!st.show[c.dataset.show];
      recompute();
      return this.debug();
    },
    face: faceCut,
    zoomToGap,
    debug() {
      if (dirty && st.open) recompute();
      return {
        open: st.open, axis: st.axis, at: st.at, flip: st.flip, range: [st.lo, st.hi], show: { ...st.show }, ms: result?.ms ?? null,
        parts: (result?.parts || []).map((p) => ({ name: p.name, label: p.label, loops: p.loops.length, edges: p.edges.map((e) => +e.len.toFixed(3)),
          arcs: p.arcs.map((a) => ({ r: a.r && +a.r.toFixed(3), len: +a.len.toFixed(3) })), corners: p.corners.map((c) => +c.deg.toFixed(2)) })),
        pairs: (result?.pairs || []).map((pr) => ({ a: pr.a, b: pr.b, gaps: pr.gaps.map((g) => +g.d.toFixed(3)).sort((x, y) => x - y), closest: pr.closest && +pr.closest.d.toFixed(3), overlap: pr.overlap })),
        labelsShown: labels.children.length,
      };
    },
  };
}

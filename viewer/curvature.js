// Curvature view (LAB, Developer mode): the model coloured by how much each
// surface bends.
//
// Loaded the first time Design > Inspect > Curvature is clicked, so the
// regular app never downloads it. The top half is plain maths (no three.js,
// no DOM), which test/deformface.js runs in Node; the bottom half is the
// overlay and its small panel.
//
// MEAN curvature, in 1 / mm: how fast the surface normal turns as you walk
// across it, averaged over the two directions. Flat reads 0, a ball of
// radius r reads 1 / r everywhere, a hollow reads negative. It is worked out
// from the normals the kernel hands over with each face (exact on an exact
// solid), one triangle at a time, so it needs no neighbour search and is
// right up to a face's edge.

// Per vertex. positions and normals are x,y,z per vertex; index is three
// vertex numbers per triangle, or null for one vertex after another.
// Without normals (a mesh that has none) each triangle is flat and reads 0.
export function meanCurvature(positions, index, normals) {
  const nV = positions.length / 3;
  const H = new Float32Array(nV), W = new Float32Array(nV);
  if (!normals || normals.length !== positions.length) return H;
  const nT = (index ? index.length : nV) / 3 | 0;
  for (let t = 0; t < nT; t++) {
    const a = index ? index[3 * t] : 3 * t, b = index ? index[3 * t + 1] : 3 * t + 1, c = index ? index[3 * t + 2] : 3 * t + 2;
    const ax = positions[3 * a], ay = positions[3 * a + 1], az = positions[3 * a + 2];
    const e1x = positions[3 * b] - ax, e1y = positions[3 * b + 1] - ay, e1z = positions[3 * b + 2] - az;
    const e2x = positions[3 * c] - ax, e2y = positions[3 * c + 1] - ay, e2z = positions[3 * c + 2] - az;
    // the triangle's own plane: u along the first side, v square to it
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    const area2 = Math.hypot(nx, ny, nz);
    const l1 = Math.hypot(e1x, e1y, e1z);
    if (!(area2 > 1e-14) || !(l1 > 1e-9)) continue;
    nx /= area2; ny /= area2; nz /= area2;
    const ux = e1x / l1, uy = e1y / l1, uz = e1z / l1;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    // the sides, and how the normal changes along each, in that plane
    const p1u = l1, p2u = e2x * ux + e2y * uy + e2z * uz, p2v = e2x * vx + e2y * vy + e2z * vz;   // p1v is 0
    const d1x = normals[3 * b] - normals[3 * a], d1y = normals[3 * b + 1] - normals[3 * a + 1], d1z = normals[3 * b + 2] - normals[3 * a + 2];
    const d2x = normals[3 * c] - normals[3 * a], d2y = normals[3 * c + 1] - normals[3 * a + 1], d2z = normals[3 * c + 2] - normals[3 * a + 2];
    const n1u = d1x * ux + d1y * uy + d1z * uz;
    const n2u = d2x * ux + d2y * uy + d2z * uz, n2v = d2x * vx + d2y * vy + d2z * vz;
    // dn = S dp: S's trace is twice the mean curvature. With E = [p1 p2]
    // (p1v = 0), trace(D E^-1) = n1u / p1u + (n2v - n1v * p2u / p1u) / p2v;
    const n1v = d1x * vx + d1y * vy + d1z * vz;
    if (Math.abs(p2v) < 1e-12) continue;
    const h = 0.5 * (n1u / p1u + (n2v - n1v * p2u / p1u) / p2v);
    if (!Number.isFinite(h)) continue;
    const w = area2;
    H[a] += h * w; H[b] += h * w; H[c] += h * w;
    W[a] += w; W[b] += w; W[c] += w;
  }
  for (let i = 0; i < nV; i++) H[i] = W[i] > 0 ? H[i] / W[i] : 0;
  return H;
}

// The range the colours span: the 2nd and 98th percentile of everything on
// screen (one sharp corner must not wash the rest out to one colour), made
// the same size either side of flat so flat always lands on the middle colour.
export function curvatureRange(arrays) {
  let n = 0;
  for (const a of arrays) n += a.length;
  if (!n) return { min: 0, max: 0, span: 0 };
  const all = new Float32Array(n);
  let o = 0;
  for (const a of arrays) { all.set(a, o); o += a.length; }
  all.sort();
  const lo = all[Math.floor((n - 1) * 0.02)], hi = all[Math.ceil((n - 1) * 0.98)];
  const span = Math.max(Math.abs(lo), Math.abs(hi));
  return { min: lo, max: hi, span: span < 1e-7 ? 0 : span };
}

// blue (hollow) > cyan > green (flat) > yellow > red (bulging), the usual way
// round for a curvature map
const STOPS = [[0.16, 0.32, 0.86], [0.12, 0.72, 0.80], [0.24, 0.76, 0.40], [0.95, 0.82, 0.22], [0.89, 0.24, 0.18]];
export function curvatureColor(h, span, out = [0, 0, 0]) {
  const t = span > 0 ? Math.max(0, Math.min(1, 0.5 + 0.5 * (h / span))) : 0.5;
  const x = t * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
  for (let k = 0; k < 3; k++) out[k] = STOPS[i][k] + (STOPS[i + 1][k] - STOPS[i][k]) * f;
  return out;
}
export const CURVATURE_GRADIENT = `linear-gradient(90deg, ${STOPS.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(" ")})`).join(", ")})`;

// ------------------------------------------------------------- the overlay
const CSS = `
#dz-curv { top: 56px; right: 12px; width: 300px; padding: 0 0 10px; z-index: 31; }
body.dz-ribbon #dz-curv { top: 104px; }
#dz-curv h3 { margin: 0; padding: 9px 12px 7px; font-size: 13px; font-weight: 650; display: flex; align-items: center; gap: 8px; border-bottom: 1px solid var(--border, #26314a); }
#dz-curv h3 .lab { font-size: 10px; letter-spacing: .08em; padding: 1px 5px; border-radius: 5px; background: #b48cf2; color: #1a1326; font-weight: 700; }
#dz-curv h3 .x { margin-left: auto; border: 0; background: transparent; color: inherit; font-size: 16px; line-height: 1; cursor: pointer; padding: 0 2px; }
#dz-curv .bar { height: 12px; margin: 10px 12px 0; border-radius: 6px; }
#dz-curv .ends { display: flex; justify-content: space-between; gap: 6px; margin: 4px 12px 0; font: 11px ui-monospace, Consolas, monospace; }
#dz-curv .ends span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#dz-curv .note { margin: 8px 12px 0; font-size: 11.5px; color: var(--muted, #8ea0c0); overflow-wrap: anywhere; }
#dz-curv .note b { color: inherit; font-weight: 600; }
`;

let open = null;      // { el, group, off, close }

// a bend as the radius of the ball that bends as much: short enough for the legend's ends
const radius = (k) => { const r = 1 / Math.abs(k); return `r ${r >= 100 ? Math.round(r) : r.toFixed(1)} mm`; };

// The numbers for what is on screen, for the panel and for an assistant.
export function measure(meshes) {
  const parts = [];
  for (const m of meshes) {
    const g = m.geometry, pos = g?.attributes?.position, nrm = g?.attributes?.normal;
    if (!m.isMesh || !m.visible || !pos) continue;
    parts.push({ mesh: m, H: meanCurvature(pos.array, g.index?.array ?? null, nrm?.array ?? null), exact: !!nrm && !!m.userData?.faceName });
  }
  const range = curvatureRange(parts.map((p) => p.H));
  return { parts, range };
}

export function toggleCurvature({ host, THREE, scene }) {
  if (open) { open.close(); return false; }
  if (!document.getElementById("dz-curv-css")) {
    const st = document.createElement("style");
    st.id = "dz-curv-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = document.createElement("div");
  el.id = "dz-curv";
  el.className = "dz-ui";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Curvature");
  document.body.appendChild(el);
  const group = new THREE.Group();
  group.name = "curvature-overlay";
  scene.add(group);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

  const clear = () => {
    for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); }
  };
  const draw = () => {
    clear();
    const { parts, range } = measure(host.modelMeshes());
    const rgb = [0, 0, 0];
    for (const { mesh, H } of parts) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", mesh.geometry.attributes.position);
      if (mesh.geometry.index) g.setIndex(mesh.geometry.index);
      const col = new Float32Array(H.length * 3);
      for (let i = 0; i < H.length; i++) { curvatureColor(H[i], range.span, rgb); col[3 * i] = rgb[0]; col[3 * i + 1] = rgb[1]; col[3 * i + 2] = rgb[2]; }
      g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      const o = new THREE.Mesh(g, mat);
      mesh.updateMatrixWorld(true);
      o.matrixAutoUpdate = false;
      o.matrix.copy(mesh.matrixWorld);
      o.renderOrder = 5;
      o.raycast = () => {};            // clicks go to the model under it
      group.add(o);
    }
    const meshOnly = parts.length > 0 && parts.every((p) => !p.exact);
    el.innerHTML = `<h3>Curvature<span class="lab">LAB</span><button type="button" class="x" title="Close (Esc)" aria-label="Close">×</button></h3>`
      + `<div class="bar" style="background:${CURVATURE_GRADIENT}"></div>`
      + `<div class="ends"><span title="Most hollow on screen">${range.span ? `hollow, ${radius(range.span)}` : "hollow"}</span><span>flat</span><span title="Most bulging on screen">${range.span ? `bulging, ${radius(range.span)}` : "bulging"}</span></div>`
      + `<div class="note">${!parts.length ? "Nothing on screen to measure."
        : !range.span ? "Every face on screen is <b>flat</b>."
        : `Mean curvature: how sharply each spot bends. An even colour is an even bend; a sudden band is a crease or a ripple. Full scale here is <b>${range.span.toFixed(range.span < 0.01 ? 4 : 3)} per mm</b>.`}`
      + `${meshOnly ? " This model is a mesh, so the reading is as coarse as its triangles." : ""}</div>`;
    host.requestRender?.();
    return range;
  };

  const onKey = (e) => { if (e.key === "Escape" && open) { e.stopPropagation(); close(); } };
  const off = host.onBuilt?.(() => { if (open) draw(); });
  function close() {
    if (!open) return;
    open = null;
    removeEventListener("keydown", onKey, true);
    if (typeof off === "function") off();
    clear();
    scene.remove(group);
    mat.dispose();
    el.remove();
    host.requestRender?.();
  }
  el.addEventListener("click", (e) => { if (e.target.closest(".x")) close(); });
  addEventListener("keydown", onKey, true);
  open = { el, group, close, draw };
  draw();
  return true;
}
export const isCurvatureOpen = () => !!open;
export const closeCurvature = () => open?.close();
// for tests and an assistant: the range on screen without opening the panel
export const curvatureNow = (host) => measure(host.modelMeshes()).range;

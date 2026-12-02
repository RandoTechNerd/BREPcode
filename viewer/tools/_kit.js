// Shared bits for Print Lab tools (viewer/tools/*.js): one dialog look, form
// fields, and the mesh helpers every tool needs. Imported by a tool, so it
// loads with the first tool someone opens and never before.

const CSS = `
.lab-wrap{position:fixed;inset:0;z-index:300000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font:14px/1.4 system-ui,sans-serif}
.lab-card{background:var(--panel,#1d1f24);color:var(--fg,#e8e8e8);border:1px solid var(--border,#333);border-radius:12px;padding:16px;width:min(760px,95vw);max-height:92vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.4);display:grid;grid-template-columns:1fr 280px;gap:16px}
.lab-card.narrow{width:min(460px,95vw);grid-template-columns:1fr}
@media (max-width:680px){.lab-card{grid-template-columns:1fr}}
.lab-card h3{margin:0;font-size:16px;grid-column:1/-1}
.lab-card .lab-sub{margin:-8px 0 0;color:var(--muted,#9aa);grid-column:1/-1;font-size:13px}
.lab-card label.lab-l{display:block;margin:8px 0 3px;font-size:12px;color:var(--muted,#9aa)}
.lab-card input[type=text],.lab-card input[type=number],.lab-card select,.lab-card textarea{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;font:inherit}
.lab-card .lab-row{display:flex;gap:8px}.lab-card .lab-row>*{flex:1;min-width:0}
.lab-card .lab-check{display:flex;gap:6px;align-items:center;margin:8px 0 0;font-size:13px}
.lab-card .lab-drop{border:1px dashed var(--border,#555);border-radius:8px;padding:10px;text-align:center;cursor:pointer;color:var(--muted,#9aa);font-size:13px}
.lab-card .lab-drop.on{border-color:var(--accent,#4f8cff);color:inherit}
.lab-card canvas.lab-pv{width:100%;aspect-ratio:1;background:#111;border-radius:8px}
.lab-card .lab-stat{font-size:12px;color:var(--muted,#9aa);margin-top:6px;min-height:2.6em;white-space:pre-line}
.lab-card .lab-stat .bad{color:#ff8a7a}.lab-card .lab-stat .good{color:#6fd38a}
.lab-card .lab-foot{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.lab-card button{padding:7px 14px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;cursor:pointer;font:inherit}
.lab-card button.go{background:var(--accent,#4f8cff);border-color:var(--accent,#4f8cff);color:#fff}
.lab-card button:disabled{opacity:.45;cursor:default}
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// dialog({ title, sub, narrow, fields: html, side: html, buttons: [{id,label,go}] })
// -> { root, $, close, stat(msg), onClose(fn) }
export function dialog({ title, sub = "", narrow = false, body = "", side = "", buttons = [] }) {
  if (!document.getElementById("lab-css")) {
    const st = document.createElement("style"); st.id = "lab-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  document.querySelector(".lab-wrap")?.remove();
  const root = document.createElement("div");
  root.className = "lab-wrap";
  root.innerHTML = `<div class="lab-card${narrow ? " narrow" : ""}" role="dialog" aria-label="${esc(title)}">
    <h3>${esc(title)}</h3>${sub ? `<p class="lab-sub">${sub}</p>` : ""}
    <div class="lab-body">${body}</div>
    ${narrow ? "" : `<div class="lab-side">${side}<div class="lab-stat"></div></div>`}
    ${narrow ? '<div class="lab-stat"></div>' : ""}
    <div class="lab-foot"><button data-b="close">Close</button>${buttons.map((b) => `<button data-b="${esc(b.id)}" class="${b.go ? "go" : ""}">${esc(b.label)}</button>`).join("")}</div>
  </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const closers = [];
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  function close() { root.remove(); removeEventListener("keydown", onKey, true); for (const f of closers) try { f(); } catch { /* */ } }
  addEventListener("keydown", onKey, true);
  root.addEventListener("pointerdown", (e) => { if (e.target === root) close(); });
  $('[data-b="close"]').addEventListener("click", close);
  const statEl = $(".lab-stat");
  return {
    root, $, close,
    button: (id) => $(`[data-b="${id}"]`),
    stat: (html) => { statEl.innerHTML = html; },
    onClose: (f) => closers.push(f),
  };
}

// form field html helpers
export const num = (id, label, value, { min = "", max = "", step = "any" } = {}) =>
  `<div><label class="lab-l" for="${id}">${esc(label)}</label><input id="${id}" type="number" value="${value}" min="${min}" max="${max}" step="${step}" /></div>`;
export const sel = (id, label, options, value) =>
  `<div><label class="lab-l" for="${id}">${esc(label)}</label><select id="${id}">${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
export const txt = (id, label, value = "") =>
  `<div><label class="lab-l" for="${id}">${esc(label)}</label><input id="${id}" type="text" value="${esc(value)}" spellcheck="false" /></div>`;
export const check = (id, label, on = false) =>
  `<label class="lab-check"><input id="${id}" type="checkbox"${on ? " checked" : ""} /> ${esc(label)}</label>`;
export const row = (...cells) => `<div class="lab-row">${cells.join("")}</div>`;

// Read a value from the dialog: numbers come back as numbers.
export function val(d, id) {
  const el = d.$(`#${id}`);
  if (!el) return undefined;
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number") { const v = parseFloat(el.value); return Number.isFinite(v) ? v : parseFloat(el.defaultValue); }
  return el.value;
}

// A picture picker (click, drop or paste) -> { width, height, data } RGBA.
export function picturePicker(d, dropSel, onPicture, max = 1024) {
  const drop = d.$(dropSel);
  const input = document.createElement("input");
  input.type = "file"; input.accept = "image/*"; input.hidden = true;
  drop.after(input);
  const take = async (f) => {
    try {
      const img = await loadPicture(f, max);
      drop.textContent = `${f.name || "Pasted picture"} (${img.width} × ${img.height})`;
      drop.classList.add("on");
      onPicture(img, f);
    } catch (e) { d.stat(`<span class="bad">${esc(e.message || e)}</span>`); }
  };
  drop.addEventListener("click", () => input.click());
  input.addEventListener("change", () => input.files[0] && take(input.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("on"); });
  drop.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) take(f); });
  const onPaste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); take(f); } };
  addEventListener("paste", onPaste, true);
  d.onClose(() => removeEventListener("paste", onPaste, true));
}

export async function loadPicture(file, max = 1024) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("that file isn't a picture this browser can open")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || max) * k)), h = Math.max(1, Math.round((img.naturalHeight || max) * k));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    const c = cv.getContext("2d"); c.drawImage(img, 0, 0, w, h);
    return { width: w, height: h, data: c.getImageData(0, 0, w, h).data };
  } finally { URL.revokeObjectURL(url); }
}

// ------------------------------------------------------------- mesh helpers
// Triangles are a flat Float32Array: x,y,z for 3 corners per triangle.

export function bounds(tris) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) for (let k = 0; k < 3; k++) {
    const v = tris[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v;
  }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

// Binary STL bytes from triangles (normals computed).
export function toSTL(tris, header = "BREPcode Print Lab") {
  const n = Math.floor(tris.length / 9);
  const buf = new ArrayBuffer(84 + n * 50), dv = new DataView(buf);
  for (let i = 0; i < Math.min(80, header.length); i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, n, true);
  let o = 84;
  for (let t = 0; t < n; t++) {
    const p = t * 9;
    const ux = tris[p + 3] - tris[p], uy = tris[p + 4] - tris[p + 1], uz = tris[p + 5] - tris[p + 2];
    const vx = tris[p + 6] - tris[p], vy = tris[p + 7] - tris[p + 1], vz = tris[p + 8] - tris[p + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true); o += 12;
    for (let k = 0; k < 9; k++) { dv.setFloat32(o, tris[p + k], true); o += 4; }
    o += 2;
  }
  return new Uint8Array(buf);
}

// Triangles from binary or ASCII STL bytes.
export function fromSTL(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === u8.length) {
      const out = new Float32Array(n * 9);
      for (let t = 0; t < n; t++) for (let k = 0; k < 9; k++) out[t * 9 + k] = dv.getFloat32(84 + t * 50 + 12 + k * 4, true);
      return out;
    }
  }
  const txt = new TextDecoder().decode(u8);
  const v = [...txt.matchAll(/vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g)].map((m) => [+m[1], +m[2], +m[3]]).flat();
  return new Float32Array(v);
}

// Weld corners that sit within eps -> { verts: Float32Array, faces: Uint32Array }.
export function weld(tris, eps = 1e-4) {
  const map = new Map(), verts = [], faces = new Uint32Array(tris.length / 3);
  const q = (x) => Math.round(x / eps);
  for (let i = 0; i < tris.length; i += 3) {
    const key = `${q(tris[i])},${q(tris[i + 1])},${q(tris[i + 2])}`;
    let id = map.get(key);
    if (id === undefined) { id = verts.length / 3; map.set(key, id); verts.push(tris[i], tris[i + 1], tris[i + 2]); }
    faces[i / 3] = id;
  }
  return { verts: new Float32Array(verts), faces };
}

// Signed volume (mm³), positive for an outward-facing closed mesh.
export function volume(tris) {
  let v = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = tris.subarray(i, i + 9);
    v += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v / 6;
}

// Show a mesh in a small preview canvas with its own little three.js scene.
// Returns { set(tris, colors?), dispose() }. colors: optional array of
// { tris, color } groups instead of one mesh.
export function preview(host, canvas) {
  const THREE = host.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333344, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(1, -1.5, 2); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100000);
  const group = new THREE.Group(); scene.add(group);
  let raf = 0, angle = 0.7, spin = true, dist = 100, center = new THREE.Vector3();
  const resize = () => { const w = canvas.clientWidth || 280; renderer.setSize(w, w, false); cam.aspect = 1; cam.updateProjectionMatrix(); };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    if (spin) angle += 0.006;
    cam.position.set(center.x + Math.cos(angle) * dist, center.y + Math.sin(angle) * dist, center.z + dist * 0.75);
    cam.up.set(0, 0, 1); cam.lookAt(center);
    renderer.render(scene, cam);
  };
  canvas.addEventListener("pointerdown", () => { spin = !spin; });
  resize(); frame();
  return {
    set(groups) {
      for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); c.material.dispose(); }
      const list = groups instanceof Float32Array ? [{ tris: groups, color: "#cfd6e0" }] : groups;
      const all = [];
      for (const g of list) {
        if (!g.tris?.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(g.tris, 3));
        geo.computeVertexNormals();
        group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: g.color || "#cfd6e0", roughness: 0.6, metalness: 0.05, side: THREE.DoubleSide, transparent: g.opacity != null, opacity: g.opacity ?? 1 })));
        all.push(g.tris);
      }
      if (!all.length) return;
      const box = new THREE.Box3().setFromObject(group);
      box.getCenter(center);
      dist = Math.max(10, box.getSize(new THREE.Vector3()).length() * 1.4);
      resize();
    },
    dispose() { cancelAnimationFrame(raf); renderer.dispose(); },
  };
}

export { esc };

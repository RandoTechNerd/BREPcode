// notes.js: notes pinned to spots on the model, in every mode.
//
// A note is a few words tied to a point: "glue this face", "check the fit
// here", "print 2 of these". They live in the CODE, as one comment line at
// the very end, so they travel with the model: a share link, a saved file, a
// copy pasted into a chat all carry them, and Ctrl+Z undoes them like any edit.
//
//   // notes: [{"at":[10,20,12],"text":"glue this face"}]
//
// The Notes button (Tinker's and Design's toolbars, Code's Toolbox) arms the
// tool: the next click on the model or the plate pins a note there and opens
// it for typing. Click a pin to change or delete it.

export const NOTES_MARK = "// notes: ";

// -> [{ at: [x, y, z], text, item? }]
export function readNotes(text) {
  const src = String(text ?? ""), i = src.lastIndexOf(NOTES_MARK);
  if (i < 0 || (i > 0 && src[i - 1] !== "\n")) return [];
  const end = src.indexOf("\n", i);
  try {
    const list = JSON.parse(src.slice(i + NOTES_MARK.length, end < 0 ? undefined : end));
    return Array.isArray(list) ? list.filter((n) => Array.isArray(n?.at) && n.at.length === 3 && typeof n.text === "string") : [];
  } catch { return []; }
}
// the text with its notes line replaced (or added, or dropped when there are none)
export function withNotes(text, notes) {
  let src = String(text ?? "");
  const i = src.lastIndexOf(NOTES_MARK);
  if (i >= 0 && (i === 0 || src[i - 1] === "\n")) {
    const end = src.indexOf("\n", i);
    src = src.slice(0, i) + (end < 0 ? "" : src.slice(end + 1));
  }
  if (!notes?.length) return src;
  if (src && !src.endsWith("\n")) src += "\n";
  return `${src}${NOTES_MARK}${JSON.stringify(notes.map((n) => ({ ...n, at: n.at.map((v) => Math.round(v * 100) / 100) })))}\n`;
}

const CSS = `
#notes-layer { position: fixed; inset: 0; pointer-events: none; z-index: 7; overflow: hidden; }
body.notes-off #notes-layer .nt-pin { display: none; }
.nt-pin { position: absolute; transform: translate(-11px, -100%); pointer-events: auto; cursor: pointer; display: flex; align-items: flex-end;
  font: 12px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: #2a2205; user-select: none; }
.nt-pin .nt-tag { display: flex; align-items: flex-start; gap: 5px; max-width: 220px; padding: 5px 8px 5px 6px; margin-bottom: 7px;
  background: #ffd866; border: 1px solid #b98f12; border-radius: 9px 9px 9px 2px; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.35); position: relative; }
.nt-pin .nt-tag::after { content: ""; position: absolute; left: 5px; bottom: -7px; border: 6px solid transparent; border-top-color: #b98f12; border-bottom: 0; }
.nt-pin svg { flex: none; margin-top: 1px; }
.nt-pin .nt-text { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow-wrap: anywhere; white-space: pre-wrap; }
.nt-pin.small .nt-text { display: none; }
.nt-pin.small .nt-tag { padding: 5px 6px; }
.nt-pin:hover { z-index: 3; }
.nt-pin:hover .nt-text { display: -webkit-box; -webkit-line-clamp: 12; }
.nt-pin.behind { opacity: 0.45; }
#notes-edit { position: fixed; z-index: 100004; width: 260px; padding: 10px; background: var(--card, #121826); color: var(--text, #dfe6f3);
  border: 1px solid var(--border, #26314a); border-radius: 10px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45); font: 12.5px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif; }
#notes-edit h4 { margin: 0 0 6px; font-size: 12.5px; display: flex; align-items: center; gap: 6px; }
#notes-edit textarea { width: 100%; box-sizing: border-box; height: 84px; resize: vertical; padding: 6px 8px; border-radius: 7px;
  border: 1px solid var(--border, #26314a); background: var(--bg, #0c111c); color: inherit; font: inherit; }
#notes-edit textarea:focus { outline: 2px solid var(--accent, #1c66e5); outline-offset: 0; }
#notes-edit .row { display: flex; gap: 6px; margin-top: 8px; align-items: center; }
#notes-edit button { border: 1px solid var(--border, #26314a); background: transparent; color: inherit; border-radius: 6px; padding: 4px 10px; cursor: pointer; font: inherit; }
#notes-edit button.ok { background: var(--accent, #1c66e5); border-color: transparent; color: #fff; margin-left: auto; }
#notes-edit button.del { color: #ff9c9c; }
#notes-edit small { color: var(--muted, #8ea0c0); }
body.notes-armed #stage canvas, body.notes-armed canvas { cursor: crosshair !important; }
#notes-hint { position: fixed; left: 50%; top: 62px; transform: translateX(-50%); z-index: 100003; padding: 7px 12px; border-radius: 999px;
  background: #ffd866; color: #2a2205; border: 1px solid #b98f12; font: 600 12.5px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.3); }
#notes-hint button { margin-left: 8px; border: 0; background: rgba(0, 0, 0, 0.12); border-radius: 999px; padding: 2px 8px; cursor: pointer; font: inherit; color: inherit; }
`;
// a page with a folded corner and two lines: a note, plainly
export const NOTE_ICON = `<path d="M3 2.5h7l3 3v8H3z"/><path d="M10 2.5v3h3"/><path d="M5.5 8h5M5.5 10.5h3.5"/>`;
const svg = (body, size = 14) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

// host: { THREE, camera, renderer, stage, text(), write(text), pickAt(x, y), setHint?(html), onChange?(notes) }
// `write` puts the text in the editor as one undo step (a notes line changes
// nothing the kernel builds, so it need not rebuild).
export function initNotes(host) {
  const { THREE, camera, renderer } = host;
  if (!document.getElementById("notes-css")) {
    const st = document.createElement("style");
    st.id = "notes-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const layer = document.createElement("div");
  layer.id = "notes-layer";
  document.body.append(layer);

  let notes = [], seen = null, armed = false, editor = null, hintEl = null, pins = [];
  const v = new THREE.Vector3();

  function read() {
    const t = host.text();
    if (t === seen) return;
    seen = t;
    notes = readNotes(t);
    paint();
  }
  function paint() {
    layer.innerHTML = notes.map((n, i) => `<div class="nt-pin${notes.length > 6 ? " small" : ""}" data-i="${i}" title="${esc(n.text)}"><div class="nt-tag">${svg(NOTE_ICON, 13)}<span class="nt-text">${esc(n.text || "(empty note)")}</span></div></div>`).join("");
    pins = [...layer.children];
    place();
    host.onChange?.(notes);
  }
  function place() {
    if (!pins.length) return;
    const r = renderer.domElement.getBoundingClientRect();
    pins.forEach((el, i) => {
      const n = notes[i];
      if (!n) return;
      v.set(n.at[0], n.at[1], n.at[2]).project(camera);
      const off = v.z > 1 || v.z < -1;
      el.style.display = off ? "none" : "";
      el.style.left = `${r.left + (v.x * 0.5 + 0.5) * r.width}px`;
      el.style.top = `${r.top + (-v.y * 0.5 + 0.5) * r.height}px`;
    });
  }
  (function loop() { read(); place(); requestAnimationFrame(loop); })();
  setInterval(read, 400);          // a window in the background gets no frames; its notes still follow the code

  function save(next) {
    notes = next;
    const t = withNotes(host.text(), notes);
    seen = t;
    host.write(t);
    paint();
  }
  function closeEditor() { editor?.remove(); editor = null; }
  function edit(i, { fresh = false } = {}) {
    closeEditor();
    const n = notes[i];
    if (!n) return;
    editor = document.createElement("div");
    editor.id = "notes-edit";
    editor.innerHTML = `<h4>${svg(NOTE_ICON)} Note</h4><textarea placeholder="What should someone know about this spot?" maxlength="600"></textarea>`
      + `<div class="row"><button type="button" class="del" title="Delete this note">Delete</button><small>Enter saves</small><button type="button" class="ok">Save</button></div>`;
    document.body.append(editor);
    const ta = editor.querySelector("textarea");
    ta.value = n.text;
    const el = pins[i]?.getBoundingClientRect();
    const x = Math.max(8, Math.min(innerWidth - 276, (el?.left ?? innerWidth / 2) + 14)), y = Math.max(8, Math.min(innerHeight - 190, (el?.bottom ?? innerHeight / 2) + 6));
    editor.style.left = `${x}px`;
    editor.style.top = `${y}px`;
    ta.focus();
    const done = (keep) => {
      const text = ta.value.trim();
      closeEditor();
      if (!keep || !text) { save(notes.filter((_, k) => k !== i)); return; }     // deleted, or saved with nothing in it
      if (text !== n.text) save(notes.map((o, k) => (k === i ? { ...o, text } : o)));
    };
    editor.querySelector(".ok").onclick = () => done(true);
    editor.querySelector(".del").onclick = () => done(false);
    ta.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); done(true); }
      else if (e.key === "Escape") { e.preventDefault(); done(!fresh); }
    });
    for (const ev of ["keyup", "keypress", "pointerdown", "wheel"]) editor.addEventListener(ev, (e) => e.stopPropagation());
  }
  layer.addEventListener("click", (e) => {
    const pin = e.target.closest(".nt-pin");
    if (pin) { e.stopPropagation(); edit(Number(pin.dataset.i)); }
  });
  addEventListener("pointerdown", (e) => { if (editor && !editor.contains(e.target) && !e.target.closest(".nt-pin")) editor.querySelector(".ok")?.click(); }, true);

  // where a click lands: on the model, else on the plate (z = 0)
  function spotAt(x, y) {
    const hit = host.pickAt(x, y);
    if (hit?.point) return { at: [hit.point.x, hit.point.y, hit.point.z], hit };
    const r = renderer.domElement.getBoundingClientRect();
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
    const p = rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    return p ? { at: [p.x, p.y, 0], hit: null } : null;
  }
  function add(at, text = "", extra = {}) {
    save([...notes, { at, text, ...extra }]);
    return notes.length - 1;
  }
  function arm(on) {
    armed = !!on;
    document.body.classList.toggle("notes-armed", armed);
    hintEl?.remove();
    hintEl = null;
    if (armed) {
      document.body.classList.remove("notes-off");
      hintEl = document.createElement("div");
      hintEl.id = "notes-hint";
      hintEl.innerHTML = `Click the model where the note goes <button type="button">Esc</button>`;
      hintEl.querySelector("button").onclick = () => arm(false);
      document.body.append(hintEl);
    }
    host.onArm?.(armed);
  }
  // capture: ahead of the viewer's own picking, orbit and Tinker's drags
  let down = null;
  const stage = host.stage ?? renderer.domElement.parentElement;
  stage.addEventListener("pointerdown", (e) => {
    if (!armed || e.button !== 0 || e.target !== renderer.domElement) return;
    e.stopPropagation();
    e.preventDefault();
    down = [e.clientX, e.clientY];
  }, true);
  addEventListener("pointerup", (e) => {
    if (!armed || !down) return;
    const still = Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6;
    down = null;
    if (!still) return;
    const s = spotAt(e.clientX, e.clientY);
    if (!s) return;
    const extra = host.anchorFor?.(s) ?? {};
    arm(false);
    const i = add(s.at, "", extra);
    requestAnimationFrame(() => edit(i, { fresh: true }));
  }, true);
  addEventListener("keydown", (e) => { if (armed && e.key === "Escape") { e.stopImmediatePropagation(); arm(false); } }, true);

  return {
    arm, toggle: () => arm(!armed), get armed() { return armed; },
    // read from the code as it is now (not as of the last frame)
    list: () => { read(); return notes.map((n) => ({ ...n })); },
    add, edit, refresh: () => { seen = null; read(); },
    setVisible: (on) => document.body.classList.toggle("notes-off", !on),
    get visible() { return !document.body.classList.contains("notes-off"); },
  };
}

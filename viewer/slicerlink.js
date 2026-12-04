// Open in slicer, on the website.
//
// A web page cannot write a file into another program. What it can do is the
// trick MakerWorld, Printables and Meshy use: put the file at an address, then
// open a link like orcaslicer://open?file=<that address>. The browser asks
// "Open OrcaSlicer?", the slicer starts, downloads the file and opens it.
//
// So this module (loaded only when someone clicks Open in slicer) does two
// things: uploads the 3MF to brepcode.com for a day, and shows one button per
// slicer. The buttons are real clicks of their own, on purpose: browsers only
// launch an app from a fresh click, and an upload can outlast the click that
// started it.
//
// What each slicer accepts was read from its source (2026-12-01):
//   Bambu Studio  bambustudio://open?file=  (macOS: bambustudioopen://)
//                 3MF only; asks "not from a trusted site, open anyway?" once.
//   OrcaSlicer    orcaslicer://open?file=   any site, needs a download folder set.
//   Snapmaker Orca snapmaker-orca://open?file=&name=
//   Creality Print crealityprintlink://open?file=&name=
//   Elegoo Slicer elegooslicer://open?file=
//   Cura          cura://open?file=         names the file from Content-Disposition.
//   PrusaSlicer   refuses every site but printables.com and thingiverse.com,
//                 with no setting to change it, so it gets a download instead.

const LAST_KEY = "brepcode-slicer-last";
const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");

export const SLICERS = [
  { id: "bambu", name: "Bambu Studio", note: "click Yes when it asks about a trusted site",
    link: (u) => isMac ? `bambustudioopen://${encodeURIComponent(u)}` : `bambustudio://open?file=${encodeURIComponent(u)}` },
  { id: "orca", name: "OrcaSlicer", note: "needs a download folder set in its Preferences",
    link: (u) => `orcaslicer://open?file=${encodeURIComponent(u)}` },
  { id: "snapmaker", name: "Snapmaker Orca",
    link: (u, n) => `snapmaker-orca://open?file=${encodeURIComponent(u)}&name=${encodeURIComponent(n)}` },
  { id: "creality", name: "Creality Print",
    link: (u, n) => `crealityprintlink://open?file=${encodeURIComponent(u)}&name=${encodeURIComponent(n)}` },
  { id: "elegoo", name: "Elegoo Slicer",
    link: (u) => `elegooslicer://open?file=${encodeURIComponent(u)}` },
  { id: "cura", name: "UltiMaker Cura",
    link: (u) => `cura://open?file=${encodeURIComponent(u)}` },
  { id: "prusa", name: "PrusaSlicer", note: "only opens links from Printables, so this downloads the 3MF to drag in",
    download: true },
];

export function uploadUrl() {
  if (typeof window !== "undefined" && window.__BREPCODE_SLICER_UPLOAD) return window.__BREPCODE_SLICER_UPLOAD;
  return `${location.origin}/api/public/slicer-upload`;
}

// The browser hands a custom-scheme link to the OS. Inside brepcode.com's
// frame the top window is the same site, and launching from there avoids the
// rule some browsers keep for links opened from inside a frame.
function launch(url) {
  let w = window;
  try { if (window.top && window.top.document) w = window.top; } catch { w = window; }
  const a = w.document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  a.style.display = "none";
  w.document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 1000);
}

export async function upload(bytes, name, { signal } = {}) {
  const res = await fetch(`${uploadUrl()}?name=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "content-type": name.endsWith(".stl") ? "model/stl" : "model/3mf" },
    body: bytes,
    signal,
  });
  let body = null;
  try { body = await res.json(); } catch { body = null; }
  if (!res.ok || !body?.path) {
    const why = body?.error || (res.status === 404 ? "the file hand-off only runs on brepcode.com" : `HTTP ${res.status}`);
    throw new Error(why);
  }
  return { url: new URL(body.path, uploadUrl()).href, expiresAt: body.expiresAt };
}

const CSS = `
#slicer-pick{position:fixed;inset:0;z-index:300000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font:14px/1.4 system-ui,sans-serif}
#slicer-pick .sp-card{background:var(--panel,#1d1f24);color:var(--fg,#e8e8e8);border:1px solid var(--border,#333);border-radius:12px;padding:18px 18px 14px;width:min(420px,92vw);box-shadow:0 12px 40px rgba(0,0,0,.4)}
#slicer-pick h3{margin:0 0 4px;font-size:16px}
#slicer-pick .sp-status{color:var(--muted,#9aa);margin:0 0 12px;min-height:1.4em}
#slicer-pick .sp-status.err{color:#ff8a7a}
#slicer-pick .sp-list{display:grid;gap:6px}
#slicer-pick button.sp-s{display:flex;flex-direction:column;align-items:flex-start;text-align:left;padding:8px 12px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;cursor:pointer;font:inherit}
#slicer-pick button.sp-s:hover:not(:disabled){border-color:var(--accent,#4f8cff)}
#slicer-pick button.sp-s:disabled{opacity:.5;cursor:wait}
#slicer-pick button.sp-s.last{border-color:var(--accent,#4f8cff)}
#slicer-pick button.sp-s small{color:var(--muted,#9aa);font-size:12px}
#slicer-pick .sp-foot{display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px}
#slicer-pick .sp-foot small{color:var(--muted,#9aa);font-size:12px}
#slicer-pick .sp-close{padding:6px 14px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:transparent;color:inherit;cursor:pointer;font:inherit}
`;

// Show the picker. bytes = the 3MF; download() = the page's own save, used for
// PrusaSlicer and whenever the upload cannot happen.
export function openSlicerPicker({ bytes, name, download, onDone }) {
  document.getElementById("slicer-pick")?.remove();
  if (!document.getElementById("slicer-pick-css")) {
    const st = document.createElement("style");
    st.id = "slicer-pick-css";
    st.textContent = CSS;
    document.head.appendChild(st);
  }
  const last = localStorage.getItem(LAST_KEY) || "";
  const order = [...SLICERS].sort((a, b) => (b.id === last) - (a.id === last));
  const root = document.createElement("div");
  root.id = "slicer-pick";
  root.innerHTML = `<div class="sp-card" role="dialog" aria-label="Open in slicer">
    <h3>Open ${name} in your slicer</h3>
    <p class="sp-status">Getting the file ready…</p>
    <div class="sp-list">${order.map((s) => `<button class="sp-s${s.id === last ? " last" : ""}" data-id="${s.id}" ${s.download ? "" : "disabled"}>${s.name}${s.note ? `<small>${s.note}</small>` : ""}</button>`).join("")}</div>
    <div class="sp-foot"><small>The file is kept on brepcode.com for one day, then deleted.</small><button class="sp-close">Close</button></div>
  </div>`;
  document.body.appendChild(root);
  const status = root.querySelector(".sp-status");
  const ctrl = new AbortController();
  const close = () => { ctrl.abort(); root.remove(); removeEventListener("keydown", onKey, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  addEventListener("keydown", onKey, true);
  root.addEventListener("pointerdown", (e) => { if (e.target === root) close(); });
  root.querySelector(".sp-close").addEventListener("click", close);

  let fileUrl = null;
  root.querySelector(".sp-list").addEventListener("click", (e) => {
    const b = e.target.closest("button.sp-s");
    if (!b || b.disabled) return;
    const s = SLICERS.find((x) => x.id === b.dataset.id);
    localStorage.setItem(LAST_KEY, s.id);
    if (s.download) {
      download();
      status.classList.remove("err");
      status.textContent = `Saved ${name}. Drag it onto PrusaSlicer, or use File > Import.`;
      onDone?.(s, null);
      return;
    }
    launch(s.link(fileUrl, name));
    status.classList.remove("err");
    status.textContent = `Asked your browser to open ${s.name}. Allow it if the browser asks. Nothing happened? It may not be installed.`;
    onDone?.(s, fileUrl);
  });

  upload(bytes, name, { signal: ctrl.signal }).then((r) => {
    fileUrl = r.url;
    status.textContent = "Ready. Pick your slicer:";
    for (const b of root.querySelectorAll("button.sp-s")) b.disabled = false;
    root.querySelector("button.sp-s:not(:disabled)")?.focus();
  }).catch((err) => {
    if (ctrl.signal.aborted) return;
    status.classList.add("err");
    status.textContent = `Couldn't put the file online (${String(err?.message || err).slice(0, 90)}). Download it instead:`;
    const list = root.querySelector(".sp-list");
    list.innerHTML = `<button class="sp-s" data-id="prusa">Download ${name}<small>then open it from your slicer</small></button>`;
  });
  return { close };
}

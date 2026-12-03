// Picture QR maker: a QR code whose own squares draw your picture.
//
// The solver is pictoqr (viewer/vendor/pictoqr, MIT, Russ Cox's QArt idea):
// the bits after the message are free, error correction is linear, so each
// square can be steered toward the picture by Gaussian elimination. Every
// result is still a standard QR code; this window reads it back before you
// use it (the browser's BarcodeDetector where there is one, else jsQR).
//
// Loaded only when the Toolbox's "Picture QR code" is clicked. The model it
// writes carries the finished squares (pictureqr({ grid })), so building it
// later needs neither the picture nor this file.

import { createArtQR, KIND } from "./vendor/pictoqr/art/create.js";
import { rgbToOklab, oklabToRgb, clampLightness, kmeans, toHex } from "./vendor/pictoqr/art/color.js";
import { packGrid, packTones } from "./codes.js";

const NOISE = [
  ["light", "Light", "sparse around the picture, so it stands out"],
  ["outline", "Outline", "a clean margin round the subject"],
  ["even", "Even", "left to the code"],
  ["dense", "Dense", "busy"],
];
const JSQR = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";

const CSS = `
#pqr{position:fixed;inset:0;z-index:300000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font:14px/1.4 system-ui,sans-serif}
#pqr .pq-card{background:var(--panel,#1d1f24);color:var(--fg,#e8e8e8);border:1px solid var(--border,#333);border-radius:12px;padding:16px;width:min(720px,94vw);max-height:92vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.4);display:grid;grid-template-columns:1fr 260px;gap:16px}
@media (max-width:640px){#pqr .pq-card{grid-template-columns:1fr}}
#pqr h3{margin:0 0 2px;font-size:16px;grid-column:1/-1}
#pqr .pq-sub{margin:0 0 6px;color:var(--muted,#9aa);grid-column:1/-1;font-size:13px}
#pqr label{display:block;margin:8px 0 3px;font-size:12px;color:var(--muted,#9aa)}
#pqr input[type=text],#pqr input[type=number],#pqr select{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;font:inherit}
#pqr .pq-drop{border:1px dashed var(--border,#555);border-radius:8px;padding:10px;text-align:center;cursor:pointer;color:var(--muted,#9aa);font-size:13px}
#pqr .pq-drop.on{border-color:var(--accent,#4f8cff);color:inherit}
#pqr .pq-row{display:flex;gap:8px}
#pqr .pq-row>*{flex:1}
#pqr canvas{width:100%;aspect-ratio:1;background:#fff;border-radius:8px;image-rendering:pixelated}
#pqr .pq-stat{font-size:12px;color:var(--muted,#9aa);margin-top:6px;min-height:2.6em}
#pqr .pq-stat b.good{color:#6fd38a}#pqr .pq-stat b.bad{color:#ff8a7a}
#pqr .pq-credit{grid-column:1/-1;margin:0;font-size:12px;color:var(--muted,#9aa)}
#pqr .pq-credit a{color:inherit;text-decoration:underline}
#pqr .pq-foot{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
#pqr button{padding:7px 14px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;cursor:pointer;font:inherit}
#pqr button.pq-go{background:var(--accent,#4f8cff);border-color:var(--accent,#4f8cff);color:#fff}
#pqr button:disabled{opacity:.45;cursor:default}
`;

async function imageToRGBA(file, max = 512) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("that file isn't a picture this browser can open")); i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const c = cv.getContext("2d");
    c.drawImage(img, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h);
    return { width: w, height: h, data: d.data };
  } finally { URL.revokeObjectURL(url); }
}

// Colours for the print, the way pictoqr's "picture" look picks them: the
// dark squares inside the picture take its colours, held dark enough to read
// (Oklab lightness <= 0.35) and grouped into a few filaments by k-means; the
// finder, timing and other dark squares stay the main dark colour, and the
// plate is the light colour. Returns { palette: [hex], tones: Uint8Array }
// with tones[i] an index into palette for every square.
const DARK_MAX_L = 0.35;
export function printColours(r, { mode = "mono", dark = "#111111", light = "#f2f2f2", filaments = 3 } = {}) {
  const n = r.size * r.size, tones = new Uint8Array(n);
  if (mode !== "picture" || !r.analysis?.rgb) return { palette: [dark], light, tones };
  const A = r.analysis, ids = [], pts = [];
  for (let i = 0; i < n; i++) {
    if (!r.modules[i] || r.kind?.[i] !== KIND.data || A.figure[i] < 0.5) continue;
    const rgb = clampLightness([A.rgb[i * 3], A.rgb[i * 3 + 1], A.rgb[i * 3 + 2]], 0, DARK_MAX_L);
    ids.push(i); pts.push(rgbToOklab(rgb));
  }
  const k = Math.max(1, Math.min(7, filaments - 1));          // one filament is the main dark colour
  if (!ids.length) return { palette: [dark], light, tones };
  const { centers, assign } = kmeans(pts, pts.map(() => 1), Math.min(k, ids.length));
  const palette = [dark, ...centers.map((c) => toHex(clampLightness(oklabToRgb(c), 0, DARK_MAX_L)))];
  ids.forEach((i, m) => { tones[i] = 1 + assign[m]; });
  return { palette, light, tones };
}

// The code as pixels with a quiet zone, in the print's colours, for the
// preview and for reading it back.
function paint(cv, r, colours = null, scale = 8) {
  const q = 4, n = r.size + 2 * q;
  cv.width = cv.height = n * scale;
  const c = cv.getContext("2d");
  c.fillStyle = colours?.light || "#fff"; c.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < r.size; y++) for (let x = 0; x < r.size; x++) {
    const i = y * r.size + x;
    if (!r.modules[i]) continue;
    c.fillStyle = colours ? colours.palette[colours.tones[i]] || colours.palette[0] : "#000";
    c.fillRect((x + q) * scale, (y + q) * scale, scale, scale);
  }
}

let jsqrLoading = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return (jsqrLoading ??= new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = JSQR; s.async = true;
    s.onload = () => (window.jsQR ? res(window.jsQR) : rej(new Error("no decoder")));
    s.onerror = () => rej(new Error("the decoder didn't load"));
    document.head.appendChild(s);
  }));
}

// The Wi-Fi join format every phone camera reads (ZXing's WIFI: scheme):
// special characters in the name and password are escaped with a backslash.
export function wifiText({ ssid = "", password = "", security = "WPA", hidden = false } = {}) {
  const e = (s) => String(s).replace(/([\\;,:"])/g, "\\$1");
  if (!ssid) return "";
  const t = security === "nopass" ? "nopass" : security === "WEP" ? "WEP" : "WPA";
  return `WIFI:T:${t};S:${e(ssid)};${t === "nopass" ? "" : `P:${e(password)};`}${hidden ? "H:true;" : ""};`;
}

export async function readBack(cv, text) {
  try {
    if ("BarcodeDetector" in window) {
      const fmts = await window.BarcodeDetector.getSupportedFormats?.().catch(() => []) ?? [];
      if (fmts.includes("qr_code")) {
        const found = await new window.BarcodeDetector({ formats: ["qr_code"] }).detect(cv);
        return found.some((f) => f.rawValue === text) ? "ok" : found.length ? "other" : "none";
      }
    }
    const jsQR = await loadJsQR();
    const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height);
    const f = jsQR(d.data, d.width, d.height);
    return f ? (f.data === text ? "ok" : "other") : "none";
  } catch {
    return "unknown";
  }
}

// host: { hasModel, defaultText, onStamp(opts), onPlaque(opts) }
// opts = { text, size, grid, module, base, relief }
export function openPictureQr(host = {}) {
  document.getElementById("pqr")?.remove();
  if (!document.getElementById("pqr-css")) {
    const st = document.createElement("style"); st.id = "pqr-css"; st.textContent = CSS; document.head.appendChild(st);
  }
  const root = document.createElement("div");
  root.id = "pqr";
  root.innerHTML = `<div class="pq-card" role="dialog" aria-label="Picture QR code">
    <h3>Picture QR code</h3>
    <p class="pq-sub">The code's own squares draw your picture. Simple, bold pictures with one subject work best: a logo, an animal, a silhouette.</p>
    <div>
      <label for="pq-kind">What it does</label>
      <select id="pq-kind"><option value="link">Opens a link or shows text</option><option value="wifi">Joins a Wi-Fi network</option></select>
      <div id="pq-link"><label for="pq-text">Link or text</label>
      <input id="pq-text" type="text" spellcheck="false" /></div>
      <div id="pq-wifi" hidden>
        <label for="pq-ssid">Network name</label><input id="pq-ssid" type="text" spellcheck="false" autocomplete="off" />
        <label for="pq-pass">Password</label><input id="pq-pass" type="text" spellcheck="false" autocomplete="off" />
        <div class="pq-row"><div><label for="pq-sec">Security</label><select id="pq-sec"><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">None (open network)</option></select></div>
        <div><label>&nbsp;</label><label style="margin:6px 0 0;color:inherit"><input id="pq-hid" type="checkbox" /> Hidden network</label></div></div>
        <p style="font-size:12px;color:var(--muted,#9aa);margin:6px 0 0">Anyone who scans the print joins your network, so put it where you'd share the password anyway. The password stays in this browser and in your model's code; it is not sent anywhere.</p>
      </div>
      <label>Picture</label>
      <div class="pq-drop" tabindex="0">Drop a picture here, paste one, or click to choose (PNG, JPG, WebP, SVG). No picture makes a plain QR code.</div>
      <input id="pq-file" type="file" accept="image/*" hidden />
      <label for="pq-noise">Around the picture</label>
      <select id="pq-noise">${NOISE.map(([v, n, d]) => `<option value="${v}">${n}: ${d}</option>`).join("")}</select>
      <div class="pq-row">
        <div><label for="pq-mod">Square size (mm)</label><input id="pq-mod" type="number" min="0.6" max="5" step="0.1" value="1.2" /></div>
        <div><label for="pq-base">Plate (mm)</label><input id="pq-base" type="number" min="0.4" max="10" step="0.2" value="1.6" /></div>
        <div><label for="pq-rel">Squares raised (mm)</label><input id="pq-rel" type="number" min="0.2" max="5" step="0.1" value="0.8" /></div>
      </div>
      <label><input id="pq-inv" type="checkbox" /> Swap light and dark in the picture</label>
      <label for="pq-col">Colours (each is its own filament)</label>
      <select id="pq-col"><option value="mono">Two colours: dark squares on a light plate</option><option value="picture">Picture colours: the squares take the picture's colours</option></select>
      <div class="pq-row">
        <div><label for="pq-dark">Squares</label><input id="pq-dark" type="color" value="#111111" /></div>
        <div><label for="pq-light">Plate</label><input id="pq-light" type="color" value="#f2f2f2" /></div>
        <div id="pq-nf-box" hidden><label for="pq-nf">Filaments in all</label><select id="pq-nf"><option>3</option><option selected>4</option><option>5</option><option>6</option><option>8</option></select></div>
      </div>
      <button type="button" id="pq-frompic" style="margin-top:6px" disabled>Pick the two colours from the picture</button>
    </div>
    <div>
      <canvas id="pq-cv" width="8" height="8"></canvas>
      <div class="pq-stat">Pick a picture to start.</div>
    </div>
    <p class="pq-credit">Picture QR by <a href="https://github.com/nejcar20/picto-qr" target="_blank" rel="noopener">picto-qr</a>
      from <a href="https://github.com/nejcar20" target="_blank" rel="noopener">@nejcar20</a> (Jernej Jan Kočica), MIT License.</p>
    <div class="pq-foot">
      <button class="pq-close">Cancel</button>
      <button class="pq-plaque" disabled>New plaque</button>
      <button class="pq-stamp pq-go" disabled ${host.hasModel ? "" : "hidden"}>Stamp on a face</button>
    </div>
  </div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s);
  const text = $("#pq-text"), file = $("#pq-file"), drop = $(".pq-drop"), cv = $("#pq-cv"), stat = $(".pq-stat");
  text.value = host.defaultText || "https://brepcode.com";
  if (!host.hasModel) $(".pq-plaque").classList.add("pq-go");

  let image = null, result = null, timer = 0, gen = 0;
  const close = () => { root.remove(); removeEventListener("keydown", onKey, true); removeEventListener("paste", onPaste, true); };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } };
  const onPaste = (e) => {
    const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
    if (f) { e.preventDefault(); take(f); }
  };
  addEventListener("keydown", onKey, true);
  addEventListener("paste", onPaste, true);
  root.addEventListener("pointerdown", (e) => { if (e.target === root) close(); });
  $(".pq-close").addEventListener("click", close);

  async function take(f) {
    try {
      image = await imageToRGBA(f);
      drop.textContent = `${f.name || "Pasted picture"} (${image.width} × ${image.height})`;
      drop.classList.add("on");
      solve();
    } catch (e) { stat.textContent = String(e.message || e); }
  }
  drop.addEventListener("click", () => file.click());
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") file.click(); });
  file.addEventListener("change", () => file.files[0] && take(file.files[0]));
  drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("on"); });
  drop.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) take(f); });

  const kind = $("#pq-kind");
  kind.addEventListener("change", () => {
    $("#pq-link").hidden = kind.value !== "link";
    $("#pq-wifi").hidden = kind.value !== "wifi";
    later();
  });
  for (const id of ["#pq-ssid", "#pq-pass"]) $(id).addEventListener("input", () => later());
  for (const id of ["#pq-sec", "#pq-hid"]) $(id).addEventListener("change", () => later());
  const codeText = () => kind.value === "wifi"
    ? wifiText({ ssid: $("#pq-ssid").value, password: $("#pq-pass").value, security: $("#pq-sec").value, hidden: $("#pq-hid").checked })
    : text.value.trim();
  const opts = () => ({
    text: codeText(),
    module: Math.max(0.6, Number($("#pq-mod").value) || 1.2),
    base: Math.max(0.4, Number($("#pq-base").value) || 1.6),
    relief: Math.max(0.2, Number($("#pq-rel").value) || 0.8),
  });
  const later = () => { clearTimeout(timer); timer = setTimeout(solve, 250); };
  for (const el of [text, $("#pq-noise"), $("#pq-inv")]) el.addEventListener(el === text ? "input" : "change", later);
  // colours change the look, not the code: repaint and read it back again
  const colourOpts = () => ({ mode: $("#pq-col").value, dark: $("#pq-dark").value, light: $("#pq-light").value, filaments: Number($("#pq-nf").value) || 4 });
  const recolour = () => { $("#pq-nf-box").hidden = $("#pq-col").value !== "picture"; if (result) recheck(); };
  for (const id of ["#pq-col", "#pq-dark", "#pq-light", "#pq-nf"]) $(id).addEventListener("input", recolour);
  $("#pq-frompic").addEventListener("click", () => {
    const p = result?.analysis?.palette;
    if (!p) return;
    $("#pq-dark").value = toHex(clampLightness(p.dark, 0, DARK_MAX_L));
    $("#pq-light").value = toHex(p.light);
    recolour();
  });
  for (const el of [$("#pq-mod"), $("#pq-base"), $("#pq-rel")]) el.addEventListener("input", paintStat);

  function paintStat() {
    if (!result) return;
    const o = opts();
    const mm = ((result.size + 8) * o.module).toFixed(0);
    const read = result.read === "ok" ? '<b class="good">Reads correctly</b>'
      : result.read === "other" ? '<b class="bad">Reads as something else</b>'
      : result.read === "none" ? '<b class="bad">Did not read: try another picture or style</b>'
      : result.read === "checking" ? "Checking it reads…" : "Couldn't check it here: scan the preview with your phone";
    stat.innerHTML = `${read}<br>Picture match ${(result.stats.fidelity * 100).toFixed(0)}% · ${result.size} × ${result.size} squares · about ${mm} mm across`;
  }

  async function solve() {
    const o = opts();
    if (!o.text) { stat.textContent = kind.value === "wifi" ? "Type the network name." : "Type what the code should open."; return; }
    if (!image) {
      // no picture: a plain QR, made by the app's own QR engine on build
      result = null;
      cv.width = cv.height = 8;
      stat.textContent = "No picture: this makes a plain QR code. Add a picture to draw it into the code.";
      $(".pq-plaque").disabled = $(".pq-stamp").disabled = false;
      return;
    }
    const my = ++gen;
    try {
      const r = createArtQR({ text: o.text, image, noise: $("#pq-noise").value, invert: $("#pq-inv").checked, ecl: "L" });
      if (my !== gen) return;
      result = { ...r, read: "checking" };
      $("#pq-frompic").disabled = !r.analysis?.palette;
      result.colours = printColours(r, colourOpts());
      paint(cv, r, result.colours);
      paintStat();
      $(".pq-plaque").disabled = $(".pq-stamp").disabled = true;
      const read = await readBack(cv, o.text);
      if (my !== gen) return;
      result.read = read;
      paintStat();
      // a code that reads as something else is never handed over; one that we
      // could not check is, with the advice to scan it first
      const ok = read === "ok" || read === "unknown";
      $(".pq-plaque").disabled = $(".pq-stamp").disabled = !ok;
    } catch (e) {
      result = null;
      stat.textContent = String(e?.message || e).slice(0, 160);
    }
  }

  // a new look from the same code: repaint in the colours and read it back
  async function recheck() {
    const my = ++gen, r = result;
    r.colours = printColours(r, colourOpts());
    paint(cv, r, r.colours);
    r.read = "checking"; paintStat();
    $(".pq-plaque").disabled = $(".pq-stamp").disabled = true;
    const read = await readBack(cv, opts().text);
    if (my !== gen) return;
    r.read = read; paintStat();
    $(".pq-plaque").disabled = $(".pq-stamp").disabled = !(read === "ok" || read === "unknown");
  }

  const handOver = (fn) => {
    if (!fn) return;
    const o = opts();
    if (!o.text) return;
    if (!result) { fn({ plain: true, text: o.text, module: o.module, base: o.base, relief: o.relief, dark: $("#pq-dark").value, light: $("#pq-light").value }); close(); return; }
    const col = result.colours || printColours(result, colourOpts());
    const coloured = col.palette.length > 1;
    fn({ text: o.text, size: result.size, grid: packGrid(result.modules, result.size), module: o.module, base: o.base, relief: o.relief,
      dark: col.palette[0], light: col.light, ...(coloured ? { palette: col.palette, tones: packTones(col.tones, result.size) } : {}) });
    close();
  };
  $(".pq-plaque").addEventListener("click", () => handOver(host.onPlaque));
  $(".pq-stamp").addEventListener("click", () => handOver(host.onStamp));
  text.focus();
  text.select();
  solve();          // ready as a plain QR before any picture
  return { close };
}

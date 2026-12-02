// Relief plaque (Print Lab): press the model on screen into a raised plaque,
// like a coin or a medal. A depth map of the model from one view (an
// orthographic z-buffer over host.triangles()) becomes a heightfield on a
// base plate: rectangle, rounded rectangle, circle or oval, with an optional
// frame, the other side's view on the back, and a sunk-in / mirrored mode for
// stamps and molds. The solid is written with gridSolid from the lithophane
// tool, so it is closed by construction.

import { dialog, num, sel, check, row, val, preview, toSTL, esc } from "./_kit.js";
import { gridSolidSteps, runSteps, runStepsAsync } from "./lithophane.js";

// forward (the way the camera looks) and up, per named view
export const VIEWS = {
  front: { f: [0, 1, 0], up: [0, 0, 1] },
  back: { f: [0, -1, 0], up: [0, 0, 1] },
  top: { f: [0, 0, -1], up: [0, 1, 0] },
  bottom: { f: [0, 0, 1], up: [0, -1, 0] },
  left: { f: [1, 0, 0], up: [0, 0, 1] },
  right: { f: [-1, 0, 0], up: [0, 0, 1] },
};
export const OPPOSITE = { front: "back", back: "front", top: "bottom", bottom: "top", left: "right", right: "left" };

const crossV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Screen axes for a view: right, up, and the direction toward the camera.
export function viewBasis(view) {
  const f = norm(view.f);
  let up = view.up || [0, 0, 1];
  if (Math.abs(f[0] * up[0] + f[1] * up[1] + f[2] * up[2]) > 0.98) up = Math.abs(f[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  const r = norm(crossV(f, up));
  const u = crossV(r, f);
  return { r, u, back: [-f[0], -f[1], -f[2]] };
}

// The model's outline size on screen for a view: { aw, bh }.
export function screenBox(tris, view) {
  const { r, u } = viewBasis(view);
  let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
  for (let k = 0; k < tris.length; k += 3) {
    const a = tris[k] * r[0] + tris[k + 1] * r[1] + tris[k + 2] * r[2], b = tris[k] * u[0] + tris[k + 1] * u[1] + tris[k + 2] * u[2];
    if (a < amin) amin = a; if (a > amax) amax = a; if (b < bmin) bmin = b; if (b > bmax) bmax = b;
  }
  if (!(amax > amin) || !(bmax > bmin)) throw new Error("the model is flat or empty from that side");
  return { aw: amax - amin, bh: bmax - bmin };
}

// Orthographic depth map: the height (toward the camera) of the nearest
// surface over each pixel; -Infinity where the model is not.
// -> { D, nx, ny, amin, bmin, px, aw, bh }
export function depthMap(tris, view, pxWanted, maxSide = 1400) {
  const { r, u, back } = viewBasis(view);
  const n = tris.length / 9;
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3), Hh = new Float32Array(n * 3);
  let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
  for (let k = 0; k < n * 3; k++) {
    const x = tris[k * 3], y = tris[k * 3 + 1], z = tris[k * 3 + 2];
    const a = x * r[0] + y * r[1] + z * r[2], b = x * u[0] + y * u[1] + z * u[2];
    A[k] = a; B[k] = b; Hh[k] = x * back[0] + y * back[1] + z * back[2];
    if (a < amin) amin = a; if (a > amax) amax = a; if (b < bmin) bmin = b; if (b > bmax) bmax = b;
  }
  if (!n || !(amax > amin) || !(bmax > bmin)) throw new Error("the model is flat or empty from that side");
  const aw = amax - amin, bh = bmax - bmin;
  const px = Math.max(pxWanted, Math.max(aw, bh) / maxSide);
  const nx = Math.ceil(aw / px) + 1, ny = Math.ceil(bh / px) + 1;
  const D = new Float32Array(nx * ny).fill(-Infinity);
  const put = (X, Y, h) => { const xi = Math.round(X), yi = Math.round(Y); if (xi >= 0 && yi >= 0 && xi < nx && yi < ny && h > D[yi * nx + xi]) D[yi * nx + xi] = h; };
  for (let t = 0; t < n; t++) {
    const k = t * 3;
    const X0 = (A[k] - amin) / px, Y0 = (B[k] - bmin) / px, X1 = (A[k + 1] - amin) / px, Y1 = (B[k + 1] - bmin) / px, X2 = (A[k + 2] - amin) / px, Y2 = (B[k + 2] - bmin) / px;
    const h0 = Hh[k], h1 = Hh[k + 1], h2 = Hh[k + 2];
    put(X0, Y0, h0); put(X1, Y1, h1); put(X2, Y2, h2);
    const area = (X1 - X0) * (Y2 - Y0) - (X2 - X0) * (Y1 - Y0);
    if (Math.abs(area) < 1e-12) continue;
    const xa = Math.max(0, Math.ceil(Math.min(X0, X1, X2))), xb = Math.min(nx - 1, Math.floor(Math.max(X0, X1, X2)));
    const ya = Math.max(0, Math.ceil(Math.min(Y0, Y1, Y2))), yb = Math.min(ny - 1, Math.floor(Math.max(Y0, Y1, Y2)));
    const inv = 1 / area, e = -1e-7;
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
      const w0 = ((X1 - x) * (Y2 - y) - (X2 - x) * (Y1 - y)) * inv;
      const w1 = ((X2 - x) * (Y0 - y) - (X0 - x) * (Y2 - y)) * inv;
      const w2 = 1 - w0 - w1;
      if (w0 < e || w1 < e || w2 < e) continue;
      const h = w0 * h0 + w1 * h1 + w2 * h2;
      if (h > D[y * nx + x]) D[y * nx + x] = h;
    }
  }
  return { D, nx, ny, amin, bmin, px, aw, bh };
}

// Height at screen point (a, b): bilinear where all four pixels are covered,
// the nearest pixel at the outline, -Infinity off the model.
function sampleDepth(dm, a, b) {
  const X = (a - dm.amin) / dm.px, Y = (b - dm.bmin) / dm.px;
  if (X < -0.5 || Y < -0.5 || X > dm.nx - 0.5 || Y > dm.ny - 0.5) return -Infinity;
  const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
  const g = (x, y) => (x < 0 || y < 0 || x >= dm.nx || y >= dm.ny) ? -Infinity : dm.D[y * dm.nx + x];
  const p = g(x0, y0), q = g(x0 + 1, y0), r = g(x0, y0 + 1), s = g(x0 + 1, y0 + 1);
  if (p > -Infinity && q > -Infinity && r > -Infinity && s > -Infinity) return (p + (q - p) * fx) * (1 - fy) + (r + (s - r) * fx) * fy;
  return g(Math.round(X), Math.round(Y));
}

export const BASES = [["rect", "Rectangle"], ["rounded", "Rounded rectangle"], ["circle", "Circle"], ["oval", "Oval"]];
export const DEFAULTS = {
  view: "front", backView: "back", base: "rounded", width: 80, height: 60, corner: 8,
  baseT: 2.5, reliefH: 3, step: 0.6, frameW: 3, frameH: 2, res: 0.25,
  twoSided: false, negative: false, mirror: false,
};
const MAX_CELLS = 200_000;   // about 800k triangles, see lithophane.js MAX_TRIS

// Signed distance (mm, negative inside) of the base outline, centred on (0, 0).
export function baseSD(o) {
  const a = o.width / 2, b = (o.base === "circle" ? o.width : o.height) / 2;
  if (o.base === "circle") return (x, y) => Math.hypot(x, y) - a;
  if (o.base === "oval") { const m = Math.min(a, b); return (x, y) => (Math.hypot(x / a, y / b) - 1) * m; }
  const rc = o.base === "rounded" ? Math.max(0, Math.min(o.corner, a - 0.01, b - 0.01)) : 0;
  return (x, y) => {
    const qx = Math.abs(x) - (a - rc), qy = Math.abs(y) - (b - rc);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rc;
  };
}

// The plaque. tris: the model's world triangles. view / backView: names from
// VIEWS or { f, up } objects. -> generator returning { tris, info }
export function* reliefSteps(tris, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const W = Math.max(10, o.width), H = o.base === "circle" ? W : Math.max(10, o.height);
  const reliefH = Math.max(0.2, o.reliefH), baseT = Math.max(0.6, o.baseT);
  const step = Math.min(Math.max(0, o.step), reliefH);
  const fw = Math.max(0, o.frameW), frameH = fw > 0 ? Math.max(0, o.frameH) : 0;
  const sd = baseSD({ ...o, width: W, height: H });
  let res = Math.max(0.05, o.res);
  if ((W / res) * (H / res) > MAX_CELLS) res = Math.sqrt(W * H / MAX_CELLS);
  const nu = Math.max(8, Math.ceil(W / res)), nv = Math.max(8, Math.ceil(H / res));
  const dx = W / nu, dy = H / nv, nuv = nu + 1, nvv = nv + 1;
  const margin = 1;

  // one side: relief height (mm above the base) at every grid corner
  const side = (viewSpec, flipX) => {
    const view = typeof viewSpec === "string" ? VIEWS[viewSpec] : viewSpec;
    if (!view) throw new Error(`unknown view ${viewSpec}`);
    // fit the model's outline inside the frame, keeping its shape
    const { aw: sw, bh: sh } = screenBox(tris, view);
    let s;
    if (o.base === "circle" || o.base === "oval") {
      const ea = W / 2 - fw - margin, eb = H / 2 - fw - margin;
      if (ea <= 1 || eb <= 1) throw new Error("the frame leaves no room for the relief");
      s = 1 / Math.hypot(sw / (2 * ea), sh / (2 * eb));
    } else {
      const iw = W - 2 * (fw + margin), ih = H - 2 * (fw + margin);
      if (iw <= 1 || ih <= 1) throw new Error("the frame leaves no room for the relief");
      s = Math.min(iw / sw, ih / sh);
    }
    const dm = depthMap(tris, view, Math.min(dx, dy) / s);
    const ac = dm.amin + sw / 2, bc = dm.bmin + sh / 2;
    const raw = new Float32Array(nuv * nvv);
    let hmin = Infinity, hmax = -Infinity;
    for (let j = 0; j < nvv; j++) for (let i = 0; i < nuv; i++) {
      let x = -W / 2 + i * dx; const y = -H / 2 + j * dy;
      if (flipX) x = -x;
      const h = sampleDepth(dm, ac + x / s, bc + y / s);
      raw[j * nuv + i] = h;
      if (h > -Infinity) { if (h < hmin) hmin = h; if (h > hmax) hmax = h; }
    }
    if (!(hmax > -Infinity)) throw new Error("the model does not show from that side");
    const span = hmax - hmin, rel = new Float32Array(nuv * nvv);
    for (let k = 0; k < rel.length; k++) {
      const h = raw[k];
      rel[k] = h === -Infinity ? 0 : span < 1e-9 ? reliefH : step + (reliefH - step) * (h - hmin) / span;
    }
    return { rel, scale: s };
  };

  const mirror = !!o.mirror;
  const top = side(o.view, mirror);
  yield 0.2;
  // the back is seen from below, so it is mirrored to read the right way round
  const bot = o.twoSided ? side(o.backView || OPPOSITE[o.view] || "back", !mirror) : null;
  yield 0.35;

  const level = (rel, k, x, y) => {
    if (fw > 0 && sd(x, y) > -fw) return (o.negative ? reliefH : 0) + frameH;
    const r = rel[k];
    return o.negative ? reliefH - r : r;
  };
  const rect = o.base === "rect";
  const tris2 = yield* gridSolidSteps({
    nu, nv, dx, dy, x0: -W / 2, y0: -H / 2,
    outline: rect ? null : sd,
    stripLo: rect && !bot,
    place: (x, y, i, j, P, k) => {
      const v = j * nuv + i;
      P[k] = x; P[k + 1] = y; P[k + 2] = baseT + level(top.rel, v, x, y);
      P[k + 3] = x; P[k + 4] = y; P[k + 5] = bot ? -level(bot.rel, v, x, y) : 0;
    },
  });
  return { tris: tris2, info: { res, scale: top.scale, size: [W, H], baseT, reliefH } };
}
export const relief = (tris, opts) => runSteps(reliefSteps(tris, opts));

export const TIP = "Print it flat at 0.12 to 0.16 mm layers for fine detail. A two-sided plaque prints on its edge, or flat with supports under the back.";

// ------------------------------------------------------------- the dialog

export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Put a model on screen first: the relief plaque presses it into a plate."); return; }
  const cam = typeof host.camera === "function";
  const viewOpts = [["front", "Front"], ["back", "Back"], ["top", "Top"], ["bottom", "Bottom"], ["left", "Left"], ["right", "Right"], ...(cam ? [["camera", "The way I am looking now"]] : [])];
  const d = dialog({
    title: "Relief plaque",
    sub: "Press the model into a raised plaque, like a coin or a medal.",
    body: `
      ${row(sel("rp-view", "Seen from", viewOpts, "front"), sel("rp-base", "Plate shape", BASES, DEFAULTS.base))}
      ${row(num("rp-w", "Width (mm)", 80, { min: 10, step: 1 }), num("rp-h", "Height (mm)", 60, { min: 10, step: 1 }), num("rp-rc", "Corner radius (mm)", 8, { min: 0, step: 0.5 }))}
      ${row(num("rp-bt", "Plate thickness (mm)", 2.5, { min: 0.6, step: 0.1 }), num("rp-rh", "Relief height (mm)", 3, { min: 0.2, step: 0.1 }), num("rp-st", "Outline step (mm)", 0.6, { min: 0, step: 0.1 }))}
      ${row(num("rp-fw", "Frame width (mm)", 3, { min: 0, step: 0.5 }), num("rp-fh", "Frame height (mm)", 2, { min: 0, step: 0.1 }), num("rp-res", "Detail: mm per sample", 0.25, { min: 0.08, max: 1, step: 0.05 }))}
      ${check("rp-two", "Two-sided: the opposite view on the back")}
      ${check("rp-neg", "Sunk in (a mold: press clay or pour into it)")}
      ${check("rp-mir", "Mirror (a stamp, or a mold whose cast reads the right way)")}
      <p class="lab-sub" style="margin:10px 0 0">The outline step lifts the whole shape off the plate so its edge reads clearly. ${esc(TIP)}</p>`,
    side: `<canvas class="lab-pv" id="rp-pv"></canvas>`,
    buttons: [{ id: "stl", label: "Download STL" }, { id: "use", label: "Put in editor", go: true }],
  });
  const pv = preview(host, d.$("#rp-pv"));
  d.onClose(() => pv.dispose());
  const model = host.triangles();
  let result = null, busy = 0, timer = 0;
  d.button("stl").disabled = true; d.button("use").disabled = true;

  const sync = () => {
    const b = val(d, "rp-base");
    d.$("#rp-h").closest("div").style.display = b === "circle" ? "none" : "";
    d.$("#rp-rc").closest("div").style.display = b === "rounded" ? "" : "none";
    d.$('label[for="rp-w"]').textContent = b === "circle" ? "Diameter (mm)" : "Width (mm)";
  };
  const viewSpec = (name) => {
    if (name !== "camera") return name;
    const c = host.camera();
    return { f: c.direction, up: c.up || [0, 0, 1] };
  };
  const opts = () => {
    const v = val(d, "rp-view");
    let back = OPPOSITE[v];
    if (v === "camera") { const s = viewSpec("camera"); back = { f: s.f.map((x) => -x), up: s.up }; }
    return {
      view: viewSpec(v), backView: back, base: val(d, "rp-base"), width: val(d, "rp-w"), height: val(d, "rp-h"), corner: val(d, "rp-rc"),
      baseT: val(d, "rp-bt"), reliefH: val(d, "rp-rh"), step: val(d, "rp-st"), frameW: val(d, "rp-fw"), frameH: val(d, "rp-fh"),
      res: val(d, "rp-res"), twoSided: val(d, "rp-two"), negative: val(d, "rp-neg"), mirror: val(d, "rp-mir"),
    };
  };
  const run = async () => {
    const my = ++busy;
    d.button("stl").disabled = true; d.button("use").disabled = true;
    d.stat("Pressing the model into the plate...");
    try {
      const r = await runStepsAsync(reliefSteps(model, opts()), (p) => { if (my === busy) d.stat(`Pressing the model into the plate... ${Math.round(p * 100)}%`); });
      if (my !== busy) return;
      result = r;
      pv.set([{ tris: r.tris, color: "#d9b56c" }]);
      const eased = r.info.res > val(d, "rp-res") + 1e-6 ? `\nDetail eased to ${r.info.res.toFixed(2)} mm per sample to keep the file a sensible size.` : "";
      d.stat(`<span class="good">Ready.</span> ${(r.tris.length / 9).toLocaleString()} triangles. The model is shown at ${(r.info.scale * 100).toFixed(0)}% of its size.${eased}`);
      d.button("stl").disabled = false; d.button("use").disabled = false;
    } catch (e) {
      if (my === busy) d.stat(`<span class="bad">${esc(e.message || e)}</span>`);
    }
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, 300); };
  for (const el of d.root.querySelectorAll(".lab-body input, .lab-body select")) el.addEventListener("change", () => { sync(); soon(); });
  sync();
  run();

  const fileBase = () => `${String(host.modelName() || "model").replace(/[^\w-]+/g, "-").slice(0, 40)}-relief`;
  d.button("stl").addEventListener("click", () => {
    if (result) host.download(`${fileBase()}.stl`, toSTL(result.tris, "BREPcode relief plaque"), "model/stl");
  });
  d.button("use").addEventListener("click", async () => {
    if (!result) return;
    const name = `${fileBase()}-${Date.now().toString(36).slice(-5)}.stl`;
    host.addMesh(name, toSTL(result.tris, "BREPcode relief plaque"));
    d.close();
    await host.showCode(`// Relief plaque of ${host.modelName() || "the model"}, made with Print Lab.\n// ${TIP}\ncolorize("#d9b56c", importedMesh(${JSON.stringify(name)}))\n`, { name: "Relief plaque" });
    host.setStatus("ok", "Relief plaque is in the editor. Ctrl+Z brings the model back.");
  });
}

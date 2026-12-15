// Developer mode: one switch (Settings > Developer mode, or ?dev=1 in the address) that shows the features that are
// not finished yet. The regular app stays short and fast; nothing is split into two builds.
//
// How a feature joins the lab: put data-lab on its control (a button, a settings row, an <option>). Off, every
// [data-lab] is hidden (and an <option> disabled, so a select cannot land on it); on, it shows with a LAB mark.
// A feature graduates by losing its data-lab. Code that a lab feature loads stays behind its own dynamic import(),
// so the regular app never downloads it.
//
// In code: isDev() to ask, onDev(fn) to hear it change, LAB lists what is in the lab now (shown in Settings and
// get_state, so the user and an AI both know what Developer mode adds).

const KEY = "brepcode-dev";
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};

// what Developer mode adds today; keep in step with the data-lab tags
export const LAB = [
  { id: "real-light", name: "Real light", what: "the live path tracer (Look > Real light) and the real engine for product shots and renders" },
  { id: "cycles", name: "Blender (Cycles) shots", what: "AI shots/render with cycles: true, through the desktop app's Blender" },
  { id: "hinge-fit", name: "Hinge fit", what: "the Fit button: your printer's H, V, C fit codes for hinged models" },
  { id: "flat-pack", name: "Flat pack", what: "the Toolbox row for Flat pack: a box printed as a flat net, outside face down, that folds up, with a hinged lid; corners click in with snap fingers, plain fingers or MADOS joints (the catalog design and brepcode.com/flat-pack are open to everyone)" },
  { id: "strength-lab", name: "Strength Lab", what: "Toolbox > Strength Lab (and the strength_check action): a stress heat map per material, weak spots, where materials need an interlock, and a slider that removes the material doing the least work" },
  { id: "deform-face", name: "Deform face", what: "Design > Modify > Deform: click a face to push a smooth bump into it (deformFace in code); the face stays one exact surface and its edges do not move. Design > Inspect > Curvature colours the model by how sharply each surface bends" },
  { id: "kernel-039", name: "Emboss, split face, cage solid", what: "Design > Modify > Emboss: raise, sink or just cut in a round or square outline on a flat face (emboss and splitFace in code, any closed 2D outline). In code only: cageSolid, a body shaped by a cage of control points, and fillet corner: and rim:" },
  { id: "shine-lab", name: "Shine lab", what: "the last entry in Material > Filament: any look from the Shine lab (silk, glitter, holographic foil, foil colours inside a see-through body), picked in the row under it; brepcode.com/shine shows them all side by side and is open to everyone" },
];

let dev = false;
const subs = new Set();

function apply() {
  const root = document.documentElement;
  root.classList.toggle("dev", dev);
  for (const o of document.querySelectorAll("option[data-lab]")) {
    o.disabled = !dev;
    o.hidden = !dev;
    if (!o.dataset.labText) o.dataset.labText = o.textContent;
    o.textContent = dev ? `${o.dataset.labText}  (LAB)` : o.dataset.labText;
    // a select left on a lab choice goes back to its first regular one
    const sel = o.parentElement?.closest?.("select") || o.parentElement;
    if (!dev && sel?.value === o.value) {
      const first = [...sel.options].find((x) => !x.hasAttribute("data-lab"));
      if (first) { sel.value = first.value; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    }
  }
  const box = document.getElementById("set-dev");
  if (box) box.checked = dev;
}

export const isDev = () => dev;
export function onDev(fn) { subs.add(fn); return () => subs.delete(fn); }
export function setDev(on) {
  on = !!on;
  ls.set(KEY, on ? "on" : "off");
  if (on === dev) { apply(); return dev; }
  dev = on;
  apply();
  for (const f of subs) { try { f(dev); } catch (e) { console.warn("dev mode:", e); } }
  return dev;
}

// once, at start: the saved choice, or the address (?dev=1 turns it on and remembers; ?dev=0 off)
export function initDev() {
  let want = ls.get(KEY) === "on";
  try {
    const q = new URLSearchParams(location.search).get("dev");
    if (q != null) { want = q === "1" || q === "on" || q === "true"; ls.set(KEY, want ? "on" : "off"); }
  } catch { /* no location */ }
  dev = want;
  apply();
  // controls added later (Breppy's settings block, a dialog built on demand) get the same treatment
  try { new MutationObserver(() => { if (document.querySelector("option[data-lab]:not([data-lab-done])")) { for (const o of document.querySelectorAll("option[data-lab]")) o.dataset.labDone = "1"; apply(); } }).observe(document.body, { childList: true, subtree: true }); } catch { /* fine */ }
  return dev;
}

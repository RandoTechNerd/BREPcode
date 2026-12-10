// Print Lab (Developer mode): Strength Lab.
//
// Pick a material for every part, say where the model is held and where it is pushed, and see how hard every
// bit of it is worked: a heat map on the model, the weak spots, what happens where two materials meet, the same
// shape in every other material, and a slider that takes away the material doing the least work.
//
// The numbers come from src/strength.js (a worker runs it). This file is the window and the picture:
//   - the model's own surface, coloured in a shader from a 3D texture of the result (smooth, not blocky)
//   - the same result as cubes once the removal slider moves: the slider is one uniform, so it is instant
//   - open(host) for a person, agent(host, args) for an assistant: both land in the same window and report.
//
// ROUGH ESTIMATES, and the window says so. See the engine's header for why.
import { esc, toSTL, weld } from "./_kit.js";
import { MATERIALS, materialById, matchMaterial, command, removalSampler, materialTable, gearMeshes } from "../../src/strength.js";

const CSS = `
.sl-card{background:var(--panel,#1d1f24);color:var(--fg,#e8e8e8);border:1px solid var(--border,#333);border-radius:12px;width:min(1280px,97vw);height:min(840px,94vh);box-shadow:0 12px 40px rgba(0,0,0,.4);display:grid;grid-template-columns:minmax(0,1fr) 380px;grid-template-rows:auto minmax(0,1fr);overflow:hidden}
@media (max-width:820px){.sl-card{grid-template-columns:1fr;grid-template-rows:auto 46vh minmax(0,1fr)}}
.sl-head{grid-column:1/-1;display:flex;align-items:center;gap:10px;padding:10px 14px;border-bottom:1px solid var(--border,#333)}
.sl-head h3{margin:0;font-size:16px}.sl-head .lab{font-size:10px;letter-spacing:.08em;padding:2px 6px;border-radius:5px;background:#b48cf2;color:#1a1326;font-weight:700}
.sl-head .rough{font-size:12px;color:var(--muted,#9aa);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sl-view{position:relative;min-height:0;background:#101216}
.sl-view canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.sl-tabs{position:absolute;left:10px;top:10px;display:flex;gap:4px}
.sl-tabs button,.sl-card .sl-b{padding:6px 11px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;cursor:pointer;font:inherit;font-size:13px}
.sl-tabs button.on{background:var(--accent,#4f8cff);border-color:var(--accent,#4f8cff);color:#fff}
.sl-card .sl-b.go{background:var(--accent,#4f8cff);border-color:var(--accent,#4f8cff);color:#fff}
.sl-card .sl-b:disabled{opacity:.45;cursor:default}
.sl-legend{position:absolute;left:10px;right:10px;bottom:10px;display:flex;align-items:center;gap:8px;font-size:12px;color:#c9d0da;pointer-events:none}
.sl-legend .bar{flex:0 0 180px;height:10px;border-radius:5px;background:linear-gradient(90deg,#2b4bd6,#1fb4c9,#39c46a,#f0d43a,#f08a2c,#e23a2e)}
.sl-legend .keys{margin-left:auto;display:flex;gap:10px}.sl-legend i{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.sl-hint{position:absolute;left:50%;top:10px;transform:translateX(-50%);background:#f0d43a;color:#1b1b12;padding:5px 10px;border-radius:8px;font-size:13px}
.sl-prog{position:absolute;left:0;right:0;bottom:0;height:3px;background:transparent}.sl-prog b{display:block;height:100%;width:0;background:var(--accent,#4f8cff);transition:width .15s}
.sl-busy{position:absolute;left:10px;bottom:34px;font-size:12px;color:#c9d0da}
.sl-side{overflow:auto;padding:12px 14px;font:13px/1.4 system-ui,sans-serif;border-left:1px solid var(--border,#333)}
.sl-side h4{margin:14px 0 6px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#9aa)}.sl-side h4:first-child{margin-top:0}
.sl-seg button.wide{grid-column:1/-1}
.sl-side select,.sl-side input[type=number],.sl-side input[type=text]{width:100%;box-sizing:border-box;padding:5px 7px;border-radius:7px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;font:inherit}
.sl-side .r{display:grid;grid-template-columns:104px minmax(0,1fr);gap:6px;align-items:center;margin:4px 0}
.sl-side .r>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted,#9aa)}
.sl-side .r2{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px}
.sl-side input[type=range]{width:100%}
.sl-big{display:flex;align-items:baseline;gap:8px}.sl-big b{font-size:30px;line-height:1}.sl-big.good b{color:#6fd38a}.sl-big.ok b{color:#f0d43a}.sl-big.bad b{color:#ff8a7a}
.sl-side table{width:100%;border-collapse:collapse;font-size:12px}.sl-side td,.sl-side th{padding:3px 4px;text-align:left;border-bottom:1px solid var(--border,#2c2f36)}
.sl-side th{color:var(--muted,#9aa);font-weight:500}.sl-side tr.pick{cursor:pointer}.sl-side tr.pick:hover{background:rgba(255,255,255,.05)}.sl-side tr.cur td{font-weight:700}
.sl-side td.n,.sl-side th.n{text-align:right;font-variant-numeric:tabular-nums}
.sl-side ul{margin:4px 0;padding-left:16px}.sl-side li{margin:3px 0}.sl-side li.go{cursor:pointer}.sl-side .muted{color:var(--muted,#9aa)}.sl-side .bad{color:#ff8a7a}.sl-side .good{color:#6fd38a}
.sl-side .foot{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.sl-focus{position:absolute;right:10px;top:10px;display:flex;gap:6px;align-items:center;max-width:62%}
.sl-focus select{max-width:230px;min-width:0;padding:6px 8px;border-radius:8px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:#e8e8e8;font:13px system-ui,sans-serif}
.sl-focus input{width:90px}.sl-focus span{font-size:12px;color:#c9d0da;white-space:nowrap}
.sl-side .sl-p{grid-template-columns:minmax(0,1fr) 68px}.sl-side .sl-p input[type=number]{padding:4px 5px}
.sl-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px}.sl-seg button{padding:5px 6px;border-radius:7px;border:1px solid var(--border,#3a3d44);background:var(--btn,#2a2d33);color:inherit;cursor:pointer;font:inherit;font-size:12px;white-space:nowrap}
.sl-seg button.on{background:var(--accent,#4f8cff);border-color:var(--accent,#4f8cff);color:#fff}
.sl-side .sl-tip{margin:4px 0 2px;font-size:11.5px;color:var(--muted,#9aa)}
`;

// colours a material is drawn in (the Materials view): by family, so PETG and PCTG read as cousins
const FAMILY_COLOR = { pla: "#e0603a", petg: "#4fa8c0", abs: "#5a5d66", pc: "#9fb7d9", pa: "#e6e0d2", pp: "#d8d8c0", tpu: "#7a5cc9", peek: "#caa14a", pei: "#c98a3a", pps: "#7d6a55", pva: "#f2f0a0" };
const colorOf = (id) => { const m = materialById(id); return (m?.id === "gflex" ? "#3fc7a3" : FAMILY_COLOR[m?.family]) || "#cfd6e0"; };
const DETAIL = { quick: 6000, normal: 14000, fine: 40000 };
const SIDES = ["-x", "+x", "-y", "+y", "-z", "+z"];
const KEY = "brepcode-strength";
const store = { get: () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } }, set: (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private window */ } } };

// ---------------------------------------------------------------- the solver, in a worker when one will start
function makeRunner() {
  let worker = null, local = false, seq = 0;
  const waits = new Map(), state = { model: null };
  const settle = () => new Promise((r) => setTimeout(r));
  function start() {
    try {
      worker = new Worker(new URL("./strength-worker.js", import.meta.url), { type: "module" });
      worker.onmessage = (e) => {
        const w = waits.get(e.data.id);
        if (!w) return;
        if (e.data.progress != null) return w.onProgress?.(e.data.progress, e.data.label);
        waits.delete(e.data.id);
        e.data.error ? w.reject(new Error(e.data.error)) : w.resolve(e.data.result);
      };
      worker.onerror = () => { local = true; worker = null; for (const w of waits.values()) w.reject(new Error("__noworker")); waits.clear(); };
    } catch { local = true; }
  }
  async function call(cmd, args, onProgress) {
    if (!worker && !local) start();
    if (!local) {
      try { return await new Promise((resolve, reject) => { const id = ++seq; waits.set(id, { resolve, reject, onProgress }); worker.postMessage({ id, cmd, args }); }); }
      catch (e) { if (e.message !== "__noworker") throw e; }
    }
    // no worker here (some embedded browsers): the page does the sums, a little jerkily
    onProgress?.(0.05, "Working it out");
    await settle();
    if (cmd !== "analyse" && !state.model && state.last) command(state, "analyse", state.last);
    if (cmd === "analyse") state.last = args;
    return command(state, cmd, args, null);
  }
  return { call, stop: () => { worker?.terminate(); worker = null; state.model = null; } };
}

// ---------------------------------------------------------------- one Strength Lab, shared by person and assistant
const lab = { host: null, run: null, parts: [], setup: null, result: null, cut: 0, view: "stress", gain: 1, ui: null, busy: false, verify: null, log: null, runNote: "" };

function readParts(host) {
  let parts = [];
  try { parts = host.parts?.() || []; } catch { parts = []; }
  if (!parts.length) { const tris = host.triangles(); if (tris.length) parts = [{ name: host.modelName() || "model", tris }]; }
  const st = store.get(), saved = st.materials || {}, key = (p) => (host.modelName?.() || "model") + "/" + p.name;
  const tagsOf = (p) => [...new Set([...(p.tags || []), ...(st.tags?.[key(p)] || [])].map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  return parts.filter((p) => p.tris?.length >= 9).map((p, i) => ({ ...p, name: String(p.name || `part ${i + 1}`) })).map((p) => ({
    name: p.name, tris: p.tris, color: p.color || null, key: key(p),
    // what the part is: tags and a note from the model's code (assembly tags:, note:, gear()) plus the person's own
    tags: tagsOf(p), note: st.notes?.[key(p)] ?? p.note ?? null, gear: p.gear || null,
    material: matchMaterial(p.material) || matchMaterial(p.finish) || (materialById(saved[p.name]) ? saved[p.name] : null) || saved["*"] || "pla",
  }));
}
function defaultSetup() { return { hold: null, load: null, dir: null, newtons: 50, kind: "push", weight: 2, unit: "kg", down: "-z", gear: null, gearWith: null, torque: 500, torqueUnit: "Nmm", layers: "z", detail: "normal", free: [], spot: 0 }; }
// A hanging weight is a pull straight down: kilograms times gravity, toward whichever way is down in use.
const UNIT_KG = { kg: 1, g: 0.001, lb: 0.45359237 };
const weightNewtons = (s) => Math.max(0.01, (+s.weight || 0) * (UNIT_KG[s.unit] || 1) * 9.81);
const torqueNmm = (s) => Math.max(0.001, +s.torque || 0) * (s.torqueUnit === "Nm" ? 1000 : 1);
// the gears that mesh with something, and what each meshes with
function gearPairs() { try { return gearMeshes(lab.parts); } catch { return []; } }
function optsOf(setup) {
  if (setup.kind === "gear") {
    const pairs = gearPairs(), gear = pairs.some((m) => m.parts.includes(setup.gear)) ? setup.gear : pairs[0]?.parts[0];
    if (!gear) throw new Error("no two parts are tagged as meshing gears: build them with gear() inside assembly()");
    const others = pairs.filter((m) => m.parts.includes(gear)).map((m) => m.parts.find((n) => n !== gear));
    setup.gear = gear; setup.gearWith = others.includes(setup.gearWith) ? setup.gearWith : others[0];
    return { hold: setup.hold || undefined, load: { gear, with: setup.gearWith, torqueNmm: torqueNmm(setup) }, layers: setup.layers, free: setup.free, keep: setup.keep || undefined, shape: lab.shape || undefined, target: DETAIL[setup.detail] || DETAIL.normal, pitch: setup.pitch || 0 };
  }
  const hang = setup.kind === "weight";
  const load = { ...(setup.load || {}), newtons: hang ? weightNewtons(setup) : setup.newtons };
  if (hang) load.dir = setup.down || "-z"; else if (setup.force) load.force = setup.force; else if (setup.dir) load.dir = setup.dir;
  return { hold: setup.hold || undefined, load, layers: setup.layers, free: setup.free, keep: setup.keep || undefined, shape: lab.shape || undefined, target: DETAIL[setup.detail] || DETAIL.normal, pitch: setup.pitch || 0 };
}

async function analyse(onProgress) {
  if (!lab.parts.length) throw new Error("nothing built: there is no model to measure");
  lab.busy = true; lab.verify = null;
  try {
    const args = { parts: lab.parts.map((p) => ({ name: p.name, tris: p.tris, material: p.material, tags: p.tags, note: p.note, gear: p.gear })), opts: { ...optsOf(lab.setup), notes: lab.runNote ? [lab.runNote] : [] }, cut: 0 };
    lab.result = await lab.run.call("analyse", args, onProgress);
    lab.cut = 0;
    // say back what "auto" turned into, so the selects and an assistant read the same thing
    const s = lab.result.report.setup;
    // the colours stretch to this part unless the person set the scale: red is its hardest-worked spot
    if (!lab.gainSet) lab.gain = Math.max(1, Math.min(60, Math.round(lab.result.report.overall.safetyFactor * 2) / 2));
    lab.used = { hold: s.hold, load: s.load, force: s.forceN };
    const m = store.get(); m.materials = { ...(m.materials || {}) };
    for (const p of lab.parts) m.materials[p.name] = p.material;
    store.set(m);
    logRun(lab.result.report);
    return lab.result.report;
  } finally { lab.busy = false; }
}
// The run log: one line per check (when, what load, what materials, the answer, the tags and notes on the parts),
// kept in this browser so a week of trials can be read back or saved as a file.
function logRun(R) {
  lab.log ||= store.get().log || [];
  const G = R.gearMesh, s = lab.setup, when = new Date();
  const load = G ? `${G.torqueNmm} N·mm through ${G.gear} + ${G.with} (${G.tangentialN} N on the tooth)` : `${R.overall.loadN} N ${s.kind === "weight" ? "hanging" : "push"}`;
  const e = { time: when.toISOString(), model: lab.host?.modelName?.() || "model", load, layersAlong: R.setup.layersAlong, materials: lab.parts.map((p) => `${p.name}: ${p.material}`),
    safetyFactor: R.overall.safetyFactor, breakLoadN: R.overall.breakLoadN, ...(G ? { toothSafety: Math.min(...G.teeth.map((t) => t.safetyFactor)) } : {}), annotations: R.annotations };
  e.line = `${when.toTimeString().slice(0, 5)} ${e.model}: ${load}, safety ${e.safetyFactor}${G ? `, tooth ${e.toothSafety}` : ""}${lab.runNote ? `. Note: ${lab.runNote}` : ""}`;
  lab.log.push(e); if (lab.log.length > 200) lab.log.splice(0, lab.log.length - 200);
  const m = store.get(); m.log = lab.log; store.set(m);
}
function saveMarks() {
  const m = store.get(); m.tags = { ...(m.tags || {}) }; m.notes = { ...(m.notes || {}) };
  for (const p of lab.parts) { m.tags[p.key] = p.tags; if (p.note) m.notes[p.key] = p.note; else delete m.notes[p.key]; }
  store.set(m);
}
async function refine(maxRemove, onProgress) {
  lab.busy = true;
  try {
    const r = await lab.run.call("refine", { maxRemove, cut: lab.cut }, onProgress);
    lab.result = { report: r.report, fields: r.fields };
    return r.curve;
  } finally { lab.busy = false; }
}
// A cleaner version of the same removal (see conformShape): smoother surfaces, optionally the same on both sides.
async function setShape(shape) {
  lab.shape = shape?.smooth || shape?.mirror ? { smooth: +shape.smooth || 0, mirror: shape.mirror || null } : null;
  lab.busy = true;
  try {
    const r = await lab.run.call("shape", { shape: lab.shape, cut: lab.cut });
    lab.result = { report: r.report, fields: r.fields }; lab.verify = null;
    lab.cut = Math.min(lab.cut, r.report.removal?.maxCut ?? 0);
  } finally { lab.busy = false; }
}
async function setCut(cut, { verify = false, onProgress = null } = {}) {
  const max = lab.result?.report.removal?.maxCut ?? 0;
  lab.cut = Math.max(0, Math.min(+cut || 0, max));
  const r = await lab.run.call(verify ? "verify" : "report", { cut: lab.cut }, onProgress);
  lab.result.report = r.report;
  lab.verify = verify ? r.verify : null;
  return r;
}

// Take the removed material out of the model for real: a smooth lump (manifold's level set of the rank) that
// the code subtracts, so the model above it stays the user's own code with its sliders.
async function makeLump(cut, edge = 0.6) {
  if (lab.grid?.of !== lab.result) { const { grid } = await lab.run.call("removal", {}); lab.grid = { of: lab.result, grid }; }
  const grid = lab.grid.grid;
  const { manifoldLib } = await import("./hollow.js");
  const M = await manifoldLib(), f = removalSampler(grid, cut), pad = grid.h * 2;
  const bounds = { min: grid.origin.map((v) => v - pad), max: grid.origin.map((v, k) => v + grid.n[k] * grid.h + pad) };
  return { M, grid, lump: M.Manifold.levelSet((p) => f(p[0], p[1], p[2]), bounds, grid.h * edge, 0) };
}
const soup = (solid) => { const mesh = solid.getMesh(), v = mesh.vertProperties, t = mesh.triVerts, np = mesh.numProp, out = new Float32Array(t.length * 3); for (let i = 0; i < t.length; i++) { out[i * 3] = v[t[i] * np]; out[i * 3 + 1] = v[t[i] * np + 1]; out[i * 3 + 2] = v[t[i] * np + 2]; } return out; };
// What is left of each part once the lump is out, as triangles with normals that are smooth over the carved
// surfaces and crisp on the model's own edges. null when a part is not a closed solid (the cubes show instead).
function creased(solid, cosLimit = 0.77) {
  const mesh = solid.getMesh(), v = mesh.vertProperties, t = mesh.triVerts, np = mesh.numProp, nv = v.length / np, nt = t.length / 3;
  const vn = new Float32Array(nv * 3), fn = new Float32Array(nt * 3), pos = new Float32Array(nt * 9), nor = new Float32Array(nt * 9);
  for (let i = 0; i < nt; i++) {
    const a = t[i * 3] * np, b = t[i * 3 + 1] * np, c = t[i * 3 + 2] * np;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    const x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx, l = Math.hypot(x, y, z) || 1;
    fn[i * 3] = x / l; fn[i * 3 + 1] = y / l; fn[i * 3 + 2] = z / l;
    for (let k = 0; k < 3; k++) { const q = t[i * 3 + k] * 3; vn[q] += x; vn[q + 1] += y; vn[q + 2] += z; }   // weighted by area
  }
  for (let q = 0; q < nv * 3; q += 3) { const l = Math.hypot(vn[q], vn[q + 1], vn[q + 2]) || 1; vn[q] /= l; vn[q + 1] /= l; vn[q + 2] /= l; }
  for (let i = 0; i < nt; i++) for (let k = 0; k < 3; k++) {
    const vi = t[i * 3 + k], o = i * 9 + k * 3, q = vi * 3;
    pos[o] = v[vi * np]; pos[o + 1] = v[vi * np + 1]; pos[o + 2] = v[vi * np + 2];
    const soft = vn[q] * fn[i * 3] + vn[q + 1] * fn[i * 3 + 1] + vn[q + 2] * fn[i * 3 + 2] > cosLimit;
    nor[o] = soft ? vn[q] : fn[i * 3]; nor[o + 1] = soft ? vn[q + 1] : fn[i * 3 + 1]; nor[o + 2] = soft ? vn[q + 2] : fn[i * 3 + 2];
  }
  return { pos, nor };
}
async function carved(cut) {
  if (!(cut > 0) || !lab.result) return null;
  const { M, lump } = await makeLump(cut, lab.parts.length > 3 ? 0.8 : 0.6);
  try {
    const out = [];
    for (const p of lab.parts) {
      if (p.solid === undefined) {
        try { const { verts, faces } = weld(p.tris, 1e-5); p.solid = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: verts, triVerts: faces })); if (!(p.solid.volume() > 0)) throw new Error("open"); }
        catch { p.solid = null; }
      }
      if (!p.solid) return null;
      const left = p.solid.subtract(lump);
      out.push(creased(left)); left.delete?.();
    }
    return out;
  } finally { lump.delete?.(); }
}
async function applyCut() {
  if (!(lab.cut > 0)) throw new Error("move the removal slider first: nothing is marked to go");
  if (lab.parts.length > 1) throw new Error("removing material from a model of several parts is not built yet: check one part at a time");
  const host = lab.host, { M, lump } = await makeLump(lab.cut);
  const lumpTris = soup(lump);
  if (lumpTris.length < 36) { lump.delete?.(); throw new Error("that cut is too small to take out: move the slider further"); }
  const stem = (host.modelName() || "model").replace(/[^\w-]+/g, "-").slice(0, 40) || "model";
  const pct = lab.result.report.removal.removedPct;
  let how;
  try {
    const name = `${stem}-unneeded.stl`;
    host.addMesh(name, toSTL(lumpTris, "BREPcode Strength Lab: material to remove"));
    await host.wrapModel((expr) => `difference(\n  ${expr},\n  importedMesh(${JSON.stringify(name)})   // Strength Lab: the ${pct}% doing the least work\n)`);
    how = "code";
  } catch {
    // no single model expression to wrap (an imported mesh, loose statements): hand back the lightened mesh
    const { verts, faces } = weld(lab.parts[0].tris, 1e-5);
    const whole = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: verts, triVerts: faces }));
    const light = whole.subtract(lump), name = `${stem}-lightened.stl`;
    host.addMesh(name, toSTL(soup(light), "BREPcode Strength Lab: lightened"));
    await host.showCode(`// ${host.modelName() || "model"}, with the ${pct}% doing the least work removed by Strength Lab.\ncolorize("#cfd6e0", importedMesh(${JSON.stringify(name)}))\n`, { name: `${host.modelName() || "model"} lightened` });
    whole.delete?.(); light.delete?.();
    how = "mesh";
  }
  lump.delete?.();
  return { applied: true, how, removedPct: pct, savedG: lab.result.report.removal.savedG };
}

// ---------------------------------------------------------------- the picture
const RAMP = `vec3 ramp(float t){t=clamp(t,0.,1.);vec3 a=vec3(.17,.29,.84),b=vec3(.12,.71,.79),c=vec3(.22,.77,.42),d=vec3(.94,.83,.23),e=vec3(.94,.54,.17),f=vec3(.89,.23,.18);
  float s=t*5.;return s<1.?mix(a,b,s):s<2.?mix(b,c,s-1.):s<3.?mix(c,d,s-2.):s<4.?mix(d,e,s-3.):mix(e,f,s-4.);}
  float lit(vec3 n){return .5+.34*abs(dot(n,normalize(vec3(.35,-.45,.82))))+.16*abs(dot(n,normalize(vec3(-.6,.5,.3))));}`;

function makeScene(canvas) {
  const THREE = lab.host.THREE;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.setClearColor(0x101216, 1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100000);
  cam.up.set(0, 0, 1);
  const root = new THREE.Group(); scene.add(root);
  const orbit = { target: new THREE.Vector3(), r: 200, az: -0.9, el: 0.5 };
  const U = { uField: { value: null }, uOrigin: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector3(1, 1, 1) }, uH: { value: 1 }, uGain: { value: 1 }, uCut: { value: 0 }, uDrop: { value: 0 }, uScale: { value: 1 }, uFocus: { value: new THREE.Vector3() }, uFocusR: { value: 0 }, uGhost: { value: 0.07 }, uMode: { value: 0 },
    uPart: { value: Array.from({ length: 16 }, () => new THREE.Vector3(0.8, 0.84, 0.88)) } };
  let raf = 0, surfaces = [], ghosts = [], cubes = null, marks = [], field = null, disposed = false, refit = 0, framed = "";
  let carvedMeshes = [], carvedCut = -1, carveOff = false, mark = null, onLoad = null, colors = [], focus = null, focusKey = "", onDouble = null, diag = 100;
  const modelBox = new THREE.Box3();
  const frame = () => {
    const w = canvas.clientWidth || 600, h = canvas.clientHeight || 400;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    // frame the whole model once it is known how wide the window is (a tall narrow view needs to stand back)
    if (refit) { orbit.r = Math.max(20, refit * 0.5 / Math.tan(cam.fov * Math.PI / 360) / Math.min(1, cam.aspect) * 1.12); refit = 0; }
    const ce = Math.cos(orbit.el);
    cam.position.set(orbit.target.x + orbit.r * ce * Math.cos(orbit.az), orbit.target.y + orbit.r * ce * Math.sin(orbit.az), orbit.target.z + orbit.r * Math.sin(orbit.el));
    cam.near = orbit.r / 200; cam.far = orbit.r * 20; cam.updateProjectionMatrix();
    cam.lookAt(orbit.target);
    renderer.render(scene, cam);
  };
  const draw = () => { if (raf || disposed) return; raf = requestAnimationFrame(() => { raf = 0; frame(); }); };
  // orbit: drag turns, wheel zooms, right-drag or shift-drag slides
  let drag = null, moved = 0;
  // the load's handle, found on screen: the ball on the arrow's tail aims it, anywhere else along it moves it
  const rayOf = (e) => { const r = canvas.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), cam); return ray; };
  const hitFull = (e) => { const h = rayOf(e).intersectObjects(surfaces.map((o) => { o.visible = true; return o; }), false)[0]; look(); return h || null; };
  const farEnd = () => mark.c.clone().addScaledVector(mark.dir, mark.kind === "weight" ? mark.len * 0.8 : -mark.len);
  function grab(e) {
    if (!mark) return null;
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const px = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; };
    const a = px(mark.c), b = px(farEnd()), dx = b[0] - a[0], dy = b[1] - a[1];
    if (mark.kind !== "weight" && Math.hypot(mx - b[0], my - b[1]) < 15) return "aim";
    const t = Math.max(0, Math.min(1, ((mx - a[0]) * dx + (my - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(mx - a[0] - dx * t, my - a[1] - dy * t) < 12 ? "move" : null;
  }
  function dragLoad(e) {
    if (drag.handle === "move") { const h = hitFull(e); if (!h) return; mark.c.copy(h.point); }
    else {
      // the tail rides a ball around the tip: where the pointer's line of sight meets that ball
      const ray = rayOf(e).ray, oc = ray.origin.clone().sub(mark.c), b = oc.dot(ray.direction), disc = b * b - (oc.dot(oc) - mark.len * mark.len);
      const tail = ray.origin.clone().addScaledVector(ray.direction, disc >= 0 ? -b - Math.sqrt(disc) : -b);
      const d = mark.c.clone().sub(tail).normalize();
      for (let a = 0; a < 3; a++) for (const sgn of [1, -1]) { const ax = new THREE.Vector3().setComponent(a, sgn); if (d.dot(ax) > 0.985) d.copy(ax); }   // a straight axis is easy to hit
      mark.dir.copy(d);
    }
    drag.changed = true; poseMark(); draw();
  }
  canvas.addEventListener("pointerdown", (e) => { const handle = e.button === 0 && !e.shiftKey ? grab(e) : null; drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey, handle }; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) { canvas.style.cursor = grab(e) ? "grab" : ""; return; }
    if (drag.handle) { canvas.style.cursor = "grabbing"; dragLoad(e); return; }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (drag.pan) {
      const k = orbit.r / (canvas.clientHeight || 400) * 0.6, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      orbit.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
    } else { orbit.az -= dx * 0.008; orbit.el = Math.max(-1.5, Math.min(1.5, orbit.el + dy * 0.008)); }
    draw();
  });
  canvas.addEventListener("pointerup", (e) => {
    const d = drag; drag = null;
    if (d?.handle) { canvas.style.cursor = ""; if (d.changed) onLoad?.({ kind: d.handle, at: mark.c.toArray(), dir: mark.dir.toArray() }); return; }
    if (d && moved < 5) onClick?.(e);
  });
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); orbit.r *= Math.exp(e.deltaY * 0.0012); draw(); }, { passive: false });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.addEventListener("dblclick", (e) => { const h = hitFull(e); if (h) onDouble?.(h.point.toArray()); });
  let onClick = null;
  const ro = new ResizeObserver(draw); ro.observe(canvas);

  // these shaders write straight to the screen, so a colour goes in as it should look (not as three's linear working value)
  const shown = (hex) => new THREE.Color(hex).convertLinearToSRGB();
  const surfaceMat = (color) => new THREE.ShaderMaterial({
    uniforms: { ...U, uColor: { value: shown(color) } }, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vW;varying vec3 vN;void main(){vW=position;vN=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `precision highp sampler3D;uniform sampler3D uField;uniform vec3 uOrigin,uSize,uColor;uniform float uH,uGain,uMode,uDrop,uScale,uFocusR;uniform vec3 uFocus;varying vec3 vW;varying vec3 vN;${RAMP}
      void main(){if(uFocusR>0.&&distance(vW,uFocus)>uFocusR)discard;vec3 n=normalize(vN);vec4 f=texture(uField,(vW-n*uH*.5-uOrigin)/uSize);if(uDrop>0.&&f.g*1.004<uDrop)discard;
      vec3 c=uMode<.5?ramp(f.r*uScale*uGain):uColor;gl_FragColor=vec4(c*lit(n),1.);}`,
  });
  function clear(list) { for (const o of list) { root.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); } list.length = 0; }
  function setParts(parts) {
    clear(surfaces); clear(ghosts);
    const box = new THREE.Box3();
    for (const p of parts) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(p.tris, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colorOf(p.material), roughness: 0.7 }));
      m.userData.part = p.name; root.add(m); surfaces.push(m);
      // the rest of the model as a faint shell: around a cut, and around the place being looked at closely
      const gm = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: "varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "uniform vec3 uFocus;uniform float uFocusR,uGhost;varying vec3 vW;void main(){if(uFocusR>0.&&distance(vW,uFocus)<uFocusR)discard;gl_FragColor=vec4(.62,.69,.78,uGhost);}" }));
      gm.visible = false; gm.geometry = geo; root.add(gm); ghosts.push(gm);
      geo.computeBoundingBox(); box.union(geo.boundingBox);
    }
    if (!lights) { lights = true; scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.2)); const s = new THREE.DirectionalLight(0xffffff, 1.3); s.position.set(1, -1.4, 2); scene.add(s); }
    // the camera only moves for a different model: checking again with another material keeps the user's view
    const key = [...box.min.toArray(), ...box.max.toArray()].map((v) => v.toFixed(1)).join();
    modelBox.copy(box); diag = box.getSize(new THREE.Vector3()).length() || 100;
    if (key !== framed) { framed = key; box.getCenter(orbit.target); refit = diag; focusKey = ""; }
    draw();
  }
  let lights = false;
  function instanced(ids, F, material, grow = 1) {
    const [nx, ny] = F.n, geo = new THREE.BoxGeometry(F.h * grow, F.h * grow, F.h * grow), mesh = new THREE.InstancedMesh(geo, material, ids.length), m = new THREE.Matrix4();
    ids.forEach((id, i) => { m.makeTranslation(F.origin[0] + (id % nx + 0.5) * F.h, F.origin[1] + (Math.floor(id / nx) % ny + 0.5) * F.h, F.origin[2] + (Math.floor(id / (nx * ny)) + 0.5) * F.h); mesh.setMatrixAt(i, m); });
    mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
    return mesh;
  }
  // the load, drawn where it acts: an arrow pushing into the spot (a ball on its tail to aim it), or a weight on a string
  function dropMark() { if (!mark) return; root.remove(mark.group); mark.group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); mark = null; }
  function poseMark() { mark.group.position.copy(mark.c); mark.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mark.dir); }
  function setMark(c, dir, len, kind) {
    dropMark();
    const group = new THREE.Group(), orange = 0xff9a2e;
    const flat = (color) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    const add = (geo, y, color = orange) => { const m = new THREE.Mesh(geo, flat(color)); m.position.y = y; m.renderOrder = 5; group.add(m); return m; };
    if (kind === "weight") {
      add(new THREE.CylinderGeometry(len * 0.012, len * 0.012, len * 0.5, 8), len * 0.25, 0xffe2b8);         // the string
      add(new THREE.CylinderGeometry(len * 0.05, len * 0.05, len * 0.05, 20), len * 0.5);                       // the neck
      add(new THREE.CylinderGeometry(len * 0.11, len * 0.15, len * 0.26, 28), len * 0.65);                      // the weight
    } else {
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -len, 0), len, orange, len * 0.3, len * 0.16);
      arrow.traverse((o) => { if (o.material) { o.material.depthTest = false; o.material.transparent = true; o.renderOrder = 5; } });
      group.add(arrow);
      add(new THREE.SphereGeometry(len * 0.075, 20, 14), -len, 0xffd9a8);                                       // the ball that aims it
    }
    mark = { group, c: c.clone(), dir: dir.clone().normalize(), len, kind };
    poseMark(); root.add(group);
  }
  function setCarved(list, cut) {
    clear(carvedMeshes);
    carveOff = list === false; carvedCut = list ? cut : -1;
    if (list) list.forEach((g, i) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(g.pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(g.nor, 3));
      const m = new THREE.Mesh(geo, surfaceMat(colors[i] || "#cfd6e0"));
      root.add(m); carvedMeshes.push(m);
    });
    look(); draw();
  }
  function setResult(F, report, parts, kind = "push") {
    clear(carvedMeshes); carvedCut = -1; carveOff = false;
    field?.dispose(); if (cubes) { root.remove(cubes); cubes.geometry.dispose(); cubes.material.dispose(); cubes = null; }
    clear(marks); dropMark();
    const [nx, ny, nz] = F.n, N = nx * ny * nz, data = new Uint8Array(N * 4), known = new Uint8Array(N), solid = [];
    let top = 1e-9; for (let id = 0; id < N; id++) if (F.alive[id] && F.util[id] > top) top = F.util[id];
    U.uScale.value = top;
    for (let id = 0; id < N; id++) if (F.alive[id]) { data[id * 4] = Math.min(255, Math.round(F.util[id] / top * 255)); data[id * 4 + 1] = F.rank[id] >= 1.5 ? 255 : Math.round(F.rank[id] * 254); data[id * 4 + 3] = 255; known[id] = 1; solid.push(id); }
    // spread the numbers one cube into the air, twice, so the surface samples plastic and not emptiness
    const sxy = nx * ny;
    for (let pass = 0; pass < 2; pass++) {
      const k2 = known.slice();
      for (let id = 0; id < N; id++) if (!known[id]) {
        const i = id % nx, j = Math.floor(id / nx) % ny, k = Math.floor(id / sxy);
        let r = 0, g = 0, c = 0;
        const see = (nb) => { if (known[nb]) { r += data[nb * 4]; g += data[nb * 4 + 1]; c++; } };
        if (i > 0) see(id - 1); if (i < nx - 1) see(id + 1); if (j > 0) see(id - nx); if (j < ny - 1) see(id + nx); if (k > 0) see(id - sxy); if (k < nz - 1) see(id + sxy);
        if (c) { data[id * 4] = r / c; data[id * 4 + 1] = g / c; k2[id] = 1; }
      }
      known.set(k2);
    }
    field = new THREE.Data3DTexture(data, nx, ny, nz);
    field.format = THREE.RGBAFormat; field.type = THREE.UnsignedByteType; field.minFilter = field.magFilter = THREE.LinearFilter; field.unpackAlignment = 1; field.needsUpdate = true;
    U.uField.value = field; U.uOrigin.value.set(...F.origin); U.uSize.value.set(nx * F.h, ny * F.h, nz * F.h); U.uH.value = F.h;
    colors = parts.map((p) => colorOf(p.material));
    parts.forEach((p, i) => { const c = shown(colorOf(p.material)); if (i < 16) U.uPart.value[i].set(c.r, c.g, c.b); if (surfaces[i]) { surfaces[i].material.dispose(); surfaces[i].material = surfaceMat(colorOf(p.material)); } });
    // the cubes: shown once the removal slider moves. aData = how hard it is worked, its removal rank, its part
    const aData = new Float32Array(solid.length * 3);
    solid.forEach((id, i) => { aData[i * 3] = F.util[id]; aData[i * 3 + 1] = F.rank[id]; aData[i * 3 + 2] = F.owner[id] - 1; });
    cubes = instanced(solid, F, new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: `attribute vec3 aData;uniform float uCut;varying vec3 vN;varying vec3 vD;void main(){vD=aData;vN=normal;
        gl_Position=aData.y<uCut?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float uGain,uMode;uniform vec3 uPart[16];varying vec3 vN;varying vec3 vD;${RAMP}
        void main(){vec3 c=uMode<.5?ramp(vD.x*uGain):uPart[int(clamp(vD.z+.5,0.,15.))];gl_FragColor=vec4(c*lit(normalize(vN)),1.);}`,
    }));
    cubes.geometry.setAttribute("aData", new THREE.InstancedBufferAttribute(aData, 3));
    cubes.visible = false; root.add(cubes);
    // where it is held (blue) and pushed (orange), the push as an arrow, and the weak spots
    const pick = (mask) => { const ids = []; for (let id = 0; id < N; id++) if (mask[id] && F.alive[id]) ids.push(id); return ids; };
    const held = pick(F.hold), pushed = pick(F.load);
    const overlay = (ids, color) => { if (!ids.length) return; const m = instanced(ids, F, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }), 1.06); m.userData.keepMat = false; root.add(m); marks.push(m); };
    overlay(held, 0x3d7bff); overlay(pushed, 0xff9a2e);
    if (pushed.length) {
      const c = new THREE.Vector3();
      for (const id of pushed) c.add(new THREE.Vector3(F.origin[0] + (id % nx + 0.5) * F.h, F.origin[1] + (Math.floor(id / nx) % ny + 0.5) * F.h, F.origin[2] + (Math.floor(id / sxy) + 0.5) * F.h));
      c.multiplyScalar(1 / pushed.length);
      setMark(c, new THREE.Vector3(...report.setup.forceN), Math.max(nx, ny, nz) * F.h * 0.28, kind);
    }
    for (const s of report.weakSpots.slice(0, 5)) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(F.h * 0.75, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9 }));
      m.position.set(...s.at); m.renderOrder = 6; root.add(m); marks.push(m);
    }
    look(); draw();
  }
  // With a cut: the carved model (smooth, from the real surface) once it is made. While the slider is still
  // moving the shader drops what is going from whatever is on screen, and the carved one follows.
  function look() {
    const cut = U.uCut.value, cutting = cut > 0 && !!cubes, smooth = cutting && carvedMeshes.length > 0, blocks = cutting && carveOff;
    const fp = focus?.part ?? -1;
    surfaces.forEach((s, i) => { s.visible = !smooth && !blocks && (fp < 0 || i === fp); });
    carvedMeshes.forEach((m, i) => { m.visible = smooth && (fp < 0 || i === fp); });
    ghosts.forEach((g, i) => { g.visible = cutting || (!!focus && i !== fp); });
    U.uGhost.value = focus ? 0.16 : 0.07; U.uFocusR.value = focus?.at ? focus.r : 0;
    if (cubes) cubes.visible = blocks;
    U.uDrop.value = cutting && !blocks && carvedCut !== cut ? cut : 0;
  }
  return {
    setParts, setResult, setCarved, draw,
    // look closely at one part, or at a ball around a spot: the camera goes there and the rest turns to a faint shell
    setFocus(f) {
      const had = !!focus, key = JSON.stringify(f || null) + framed;
      focus = null;
      if (f?.part != null && surfaces[f.part]) focus = { part: f.part };
      else if (f?.at) { focus = { at: f.at, r: f.r || diag * (f.frac || 0.18) }; U.uFocus.value.set(...f.at); }
      if (key !== focusKey) {                                      // the camera moves only for a different place
        focusKey = key;
        if (focus?.at) { orbit.target.set(...focus.at); refit = focus.r * 2.3; }
        else if (focus) { const b = surfaces[focus.part].geometry.boundingBox; b.getCenter(orbit.target); refit = b.getSize(new THREE.Vector3()).length() * 1.05; }
        else if (had) { modelBox.getCenter(orbit.target); refit = diag; }
      }
      look(); draw();
    },
    onDouble(fn) { onDouble = fn; },
    onLoad(fn) { onLoad = fn; },
    set(view, gain, cut) { U.uMode.value = view === "materials" ? 1 : 0; U.uGain.value = gain; U.uCut.value = cut; look(); draw(); },
    lookAt(p) { orbit.target.set(...p); draw(); },
    onClick(fn) { onClick = fn; },
    hit(e) { const h = hitFull(e); return h ? h.point.toArray() : null; },
    // a named direction to look from, for a picture an assistant asked for
    aim(from) { const A = { iso: [-0.9, 0.5], "iso-back": [2.2, 0.5], front: [-Math.PI / 2, 0.02], back: [Math.PI / 2, 0.02], right: [0, 0.02], left: [Math.PI, 0.02], top: [-Math.PI / 2, 1.5], bottom: [-Math.PI / 2, -1.5] }[from]; if (A) { [orbit.az, orbit.el] = A; draw(); } return !!A; },
    // drawn now, not on the next animation frame: a hidden window has no next frame
    picture() { frame(); return canvas.toDataURL("image/png"); },
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); field?.dispose(); renderer.dispose(); },
  };
}

// ---------------------------------------------------------------- the window
const fmt = (v, d = 1) => (v >= 100 ? Math.round(v) : +(+v).toFixed(d));
const opt = (v, t, cur) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(t)}</option>`;
const matOptions = (cur) => MATERIALS.map((m) => opt(m.id, m.name, cur)).join("");
const sideWord = { "-x": "left end (-X)", "+x": "right end (+X)", "-y": "front (-Y)", "+y": "back (+Y)", "-z": "bottom (-Z)", "+z": "top (+Z)" };
const regionValue = (spec) => (!spec ? "auto" : spec.side ? spec.side : spec.at ? "spot" : "auto");

function buildWindow() {
  if (!document.getElementById("sl-css")) { const st = document.createElement("style"); st.id = "sl-css"; st.textContent = CSS; document.head.appendChild(st); }
  // the kit's backdrop class (and so its stacking and dimming), without loading a dialog of its fields
  if (!document.getElementById("lab-css")) { const st = document.createElement("style"); st.id = "lab-css-min"; st.textContent = ".lab-wrap{position:fixed;inset:0;z-index:300000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font:14px/1.4 system-ui,sans-serif}"; document.head.appendChild(st); }
  document.querySelector(".lab-wrap")?.remove();
  const root = document.createElement("div");
  root.className = "lab-wrap"; root.id = "strength-lab";
  root.innerHTML = `<div class="sl-card" role="dialog" aria-label="Strength Lab">
    <div class="sl-head"><h3>Strength Lab</h3><span class="lab">LAB</span><span class="rough">Rough estimates from typical material numbers. Use it to compare and to find the weak spot, then print a test piece.</span><button class="sl-b" data-b="close">Close</button></div>
    <div class="sl-view"><canvas></canvas>
      <div class="sl-tabs"><button data-view="stress" class="on">Stress</button><button data-view="materials">Materials</button></div>
      <div class="sl-focus"><span>Look at</span><select data-focus title="Zoom in on one part or one spot; the rest turns see-through. Double-click the model to zoom in there."></select><input type="range" data-focus-r min="0.05" max="0.6" step="0.01" title="How much around the spot stays solid" hidden /></div>
      <div class="sl-hint" hidden></div><div class="sl-busy"></div>
      <div class="sl-legend"><span>relaxed</span><span class="bar"></span><span class="lim">at its limit</span><span class="keys"><span><i style="background:#3d7bff"></i>held</span><span><i style="background:#ff9a2e"></i>loaded</span><span><i style="background:#fff;border-radius:50%"></i>weak spot</span></span></div>
      <div class="sl-prog"><b></b></div></div>
    <div class="sl-side"></div></div>`;
  document.body.appendChild(root);
  const $ = (s) => root.querySelector(s), side = $(".sl-side"), view = makeScene($("canvas"));
  const ui = { root, view, armed: null };
  const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); if (ui.armed) { ui.armed = null; paintHint(); } else close(); } };
  function close() { root.remove(); removeEventListener("keydown", onKey, true); view.dispose(); if (lab.ui === ui) lab.ui = null; }
  addEventListener("keydown", onKey, true);
  $('[data-b="close"]').addEventListener("click", close);
  const progress = (f, label) => { $(".sl-prog b").style.width = `${Math.round((f || 0) * 100)}%`; $(".sl-busy").textContent = f != null && f < 1 ? label || "" : ""; };
  const paintHint = () => { const h = $(".sl-hint"); h.hidden = !ui.armed; h.textContent = ui.armed === "hold" ? "Click the model where it is held (Esc to cancel)" : lab.setup.kind === "weight" ? "Click the model where the weight hangs (Esc to cancel)" : "Click the model where it is pushed (Esc to cancel)"; };
  const fail = (e) => { progress(null); $(".sl-busy").textContent = ""; const b = side.querySelector(".sl-err"); if (b) b.textContent = String(e?.message || e); };
  ui.close = close; ui.progress = progress;

  // a clicked or dragged spot covers a small patch (about five cubes across): one cube alone reads as a pin prick
  const patch = () => lab.setup.spot || +((lab.result?.report.grid.cubeMm || 1) * 2.5).toFixed(2);
  view.onClick((e) => {
    if (!ui.armed) return;
    const p = view.hit(e);
    if (!p) return;
    const spec = { at: p.map((v) => +v.toFixed(2)), r: patch() };
    if (ui.armed === "hold") lab.setup.hold = spec; else lab.setup.load = spec;
    ui.armed = null; paintHint(); paint(); go();
  });
  // looking closely: a part, a weak spot, a joint between materials, or wherever the model was double-clicked
  const focusSel = $("[data-focus]"), focusR = $("[data-focus-r]");
  function focusSpec() {
    const f = lab.focus, R = lab.result?.report;
    if (!f) return null;
    const [k, i] = f.key.split(":");
    if (k === "part") return +i < lab.parts.length ? { part: +i } : null;
    const at = k === "spot" ? f.at : k === "weak" ? R?.weakSpots[+i]?.at : k === "joint" ? R?.interfaces[+i]?.at : null;
    return at ? { at, r: f.r || 0, frac: lab.focusFrac || 0.18 } : null;
  }
  function paintFocus() {
    const R = lab.result?.report, cur = lab.focus?.key || "";
    focusSel.innerHTML = opt("", "Whole model", cur)
      + (lab.parts.length > 1 ? lab.parts.map((p, i) => opt(`part:${i}`, `Part: ${p.name}`, cur)).join("") : "")
      + (R ? R.interfaces.map((f, i) => opt(`joint:${i}`, `Joint: ${f.parts.join(" + ")}`, cur)).join("") + R.weakSpots.map((w, i) => opt(`weak:${i}`, `Weak spot ${i + 1}: ${w.part}, ${fmt(w.safetyFactor, 2)} x`, cur)).join("") : "")
      + (lab.focus?.key === "spot" ? opt("spot", "Where I double-clicked", cur) : "");
    const spec = focusSpec();
    if (!spec && lab.focus) { lab.focus = null; focusSel.value = ""; }
    focusR.hidden = !spec?.at; focusR.value = lab.focusFrac || 0.18;
    view.setFocus(spec);
  }
  focusSel.addEventListener("change", () => { lab.focus = focusSel.value ? { key: focusSel.value } : null; paintFocus(); });
  focusR.addEventListener("input", () => { lab.focusFrac = +focusR.value; if (lab.focus) delete lab.focus.r; view.setFocus(focusSpec()); });
  view.onDouble((p) => { lab.focus = { key: "spot", at: p.map((v) => +v.toFixed(2)) }; paintFocus(); });
  ui.paintFocus = paintFocus;
  // the model's own dials, turned from here: the app rebuilds, the lab re-reads the parts and checks again
  async function turn(name, value) {
    progress(0.15, "Rebuilding the model");
    const r = await lab.host.setParam(name, value);
    if (!r.ok || !lab.host.hasModel()) { lab.params = await lab.host.params(); paint(); throw new Error(`That value did not build${r.text ? `: ${r.text}` : ""}. Put it back, or try another.`); }
    const mats = Object.fromEntries(lab.parts.map((p) => [p.name, p.material]));
    for (const p of lab.parts) p.solid?.delete?.();
    lab.parts = readParts(lab.host).map((p) => ({ ...p, material: mats[p.name] || p.material }));
    lab.result = null; lab.cut = 0; lab.verify = null; lab.grid = null;
    lab.params = await lab.host.params();
    if (!lab.parts.length) throw new Error("could not read the model's surface after that change");
    view.setParts(lab.parts);
    await go();
  }
  // the arrow (or the weight) was dragged in the picture: somewhere else on the model, or aimed another way
  view.onLoad(({ kind, at, dir }) => {
    const s = lab.setup;
    if (s.kind === "gear") { view.setResult(lab.result.fields, lab.result.report, lab.parts, s.kind); return; }   // the tooth force sits where the gears meet
    if (kind === "move") s.load = { at: at.map((v) => +v.toFixed(2)), r: s.load?.r || patch() };
    else { s.dir = dir.map((v) => +v.toFixed(3)); s.force = null; }
    paint(); go();
  });
  for (const b of root.querySelectorAll("[data-view]")) b.addEventListener("click", () => { lab.view = b.dataset.view; sync(); });
  // the carved model for the cut on the slider: made a moment after the slider rests, the newest cut wins
  let carveTimer = 0, carving = null;
  async function carveNow() {
    clearTimeout(carveTimer);
    while (carving) await carving;
    const cut = lab.cut, of = lab.result;
    if (!(cut > 0) || !of) return;
    carving = carved(cut).then((list) => { if (lab.result === of && lab.cut === cut && lab.ui === ui) view.setCarved(list || false, cut); }, () => view.setCarved(false, cut)).finally(() => { carving = null; });
    await carving;
    if (lab.cut !== cut && lab.cut > 0) return carveNow();
  }
  const carveSoon = () => { clearTimeout(carveTimer); carveTimer = setTimeout(carveNow, 70); };
  ui.carveNow = carveNow;

  function sync() {
    for (const b of root.querySelectorAll("[data-view]")) b.classList.toggle("on", b.dataset.view === lab.view);
    $(".sl-legend .bar").style.visibility = $(".sl-legend .lim").style.visibility = $(".sl-legend span").style.visibility = lab.view === "stress" ? "visible" : "hidden";
    $(".sl-legend .lim").textContent = lab.gain === 1 ? "at its limit" : `${+(100 / lab.gain).toPrecision(2)}% of its limit`;
    view.set(lab.view, lab.gain, lab.cut);
  }
  async function go() {
    try {
      const b = side.querySelector(".sl-err"); if (b) b.textContent = "";
      await analyse(progress);
      progress(1); view.setParts(lab.parts); view.setResult(lab.result.fields, lab.result.report, lab.parts, lab.setup.kind); paint();
    } catch (e) { fail(e); }
  }
  ui.show = () => { if (!lab.params) lab.host.params?.().then((list) => { lab.params = list; if (lab.ui === ui) paint(); }, () => {}); view.setParts(lab.parts); if (lab.result) view.setResult(lab.result.fields, lab.result.report, lab.parts, lab.setup.kind); paint(); carveSoon(); };

  function paint() {
    const R = lab.result?.report, s = lab.setup, used = lab.used || {};
    const holdV = regionValue(s.hold), loadV = regionValue(s.load);
    const dirV = Array.isArray(s.dir) ? "aimed" : s.dir || "auto", hang = s.kind === "weight", at = hang ? "Hangs from" : "Pushed at", pairs = gearPairs(), geary = s.kind === "gear" && pairs.length > 0;
    const gearNames = [...new Set(pairs.flatMap((m) => m.parts))], gearNow = gearNames.includes(s.gear) ? s.gear : gearNames[0], partners = pairs.filter((m) => m.parts.includes(gearNow)).map((m) => m.parts.find((n) => n !== gearNow));
    let h = `<h4>Material</h4>` + lab.parts.map((p, i) => `<div class="r"><span title="${esc(p.name)}">${esc(p.name)}</span><select data-mat="${i}">${matOptions(p.material)}</select></div>`).join("")
      + (lab.parts.length > 1 ? `<div class="r"><span>All parts</span><select data-mat="all"><option value="">set every part to...</option>${matOptions("")}</select></div>` : "");
    h += `<h4>Load</h4>
      <div class="r"><span>Held at</span><div class="r2"><select data-set="hold">${opt("auto", `Auto${holdV !== "auto" ? "" : used.hold?.shaftOf ? ": by its shaft" : used.hold?.side ? `: ${sideWord[used.hold.side]}` : ""}`, holdV)}${SIDES.map((v) => opt(v, sideWord[v], holdV)).join("")}${holdV === "spot" ? opt("spot", "the spot I clicked", holdV) : ""}</select><button class="sl-b" data-arm="hold" title="Click the model where it is held">Pick</button></div></div>
      <div class="r"><span>Load</span><div class="sl-seg"><button data-kind="push" class="${hang || geary ? "" : "on"}">Push</button><button data-kind="weight" class="${hang ? "on" : ""}">Hanging weight</button>${pairs.length ? `<button data-kind="gear" class="wide${geary ? " on" : ""}" title="Put the force that crosses the teeth on a gear, worked out from the torque">Torque through gears</button>` : ""}</div></div>
      ${geary ? `<div class="r"><span>Gear</span><select data-set="gear">${gearNames.map((n) => opt(n, n, gearNow)).join("")}</select></div>
      <div class="r"><span>Meshes with</span><select data-set="gearWith">${partners.map((n) => opt(n, n, s.gearWith || partners[0])).join("")}</select></div>
      <div class="r"><span>Torque</span><div class="r2"><input type="number" data-set="torque" min="0.001" step="any" value="${s.torque}" title="The torque this gear carries" /><select data-set="torqueUnit">${opt("Nmm", "N·mm", s.torqueUnit)}${opt("Nm", "N·m", s.torqueUnit)}</select></div></div>
      <p class="sl-tip">The other gear is taken away and its push goes on one tooth where the two meet. Held at Auto holds the gear by its shaft.</p>` : ""}
      <div class="r"${geary ? ` style="display:none"` : ""}><span>${at}</span><div class="r2"><select data-set="load">${opt("auto", `Auto${used.load?.side && loadV === "auto" ? `: ${sideWord[used.load.side]}` : ""}`, loadV)}${SIDES.map((v) => opt(v, sideWord[v], loadV)).join("")}${loadV === "spot" ? opt("spot", "the spot I clicked", loadV) : ""}</select><button class="sl-b" data-arm="load" title="Click the model where ${hang ? "the weight hangs" : "it is pushed"}">Pick</button></div></div>
      ${geary ? "" : hang ? `<div class="r"><span>Weight</span><div class="r2"><input type="number" data-set="weight" min="0.001" step="any" value="${s.weight}" /><select data-set="unit">${opt("kg", "kg", s.unit)}${opt("g", "g", s.unit)}${opt("lb", "lb", s.unit)}</select></div></div>
      <div class="r"><span>Down is</span><select data-set="down">${SIDES.map((v) => opt(v, v.toUpperCase() + (v === "-z" ? " (as it sits on the bed)" : ""), s.down)).join("")}</select></div>
      <p class="sl-tip">${fmt(weightNewtons(s))} N pulling down. Drag the weight in the picture to hang it somewhere else.</p>`
      : `<div class="r"><span>Push toward</span><select data-set="dir">${opt("auto", "Auto: across the thin side", dirV)}${SIDES.map((v) => opt(v, v.toUpperCase(), dirV)).join("")}${dirV === "aimed" ? opt("aimed", "the way I aimed the arrow", dirV) : ""}</select></div>
      <div class="r"><span>Force (newtons)</span><input type="number" data-set="newtons" min="0.1" step="any" value="${s.newtons}" title="10 N is about 1 kg hanging from it" /></div>
      <p class="sl-tip">Drag the orange arrow in the picture to push somewhere else. Drag the ball on its tail to aim it.</p>`}
      <div class="r"><span>Layers stack along</span><select data-set="layers">${["x", "y", "z"].map((v) => opt(v, v.toUpperCase() + (v === "z" ? " (as it sits on the bed)" : ""), s.layers)).join("")}</select></div>
      <div class="r"><span>Detail</span><select data-set="detail">${opt("quick", "Quick", s.detail)}${opt("normal", "Normal", s.detail)}${opt("fine", "Fine (slower, for thin parts)", s.detail)}</select></div>
      <div class="foot"><button class="sl-b go" data-do="go">${R ? "Check again" : "Check strength"}</button></div><div class="sl-err bad"></div>`;
    h += `<h4>Tags and notes</h4>` + lab.parts.map((p, i) => `<div class="r"><span title="${esc(p.name)}">${esc(p.name)}</span><input type="text" data-tags="${i}" value="${esc(p.tags.join(", "))}" placeholder="tags: gear, hinge, pin" /></div><div class="r"><span></span><input type="text" data-note="${i}" value="${esc(p.note || "")}" placeholder="note" /></div>`).join("")
      + `<p class="sl-tip">Tags and notes written in the model's code show here. What you add is remembered and goes into the run log.</p>`;
    const dials = (lab.params || []).filter((p) => p.kind === "number" || p.kind === "bool" || p.kind === "choice");
    if (dials.length) h += `<h4>Model sliders</h4>` + dials.map((p) => `<div class="r"><span title="${esc(p.name)}">${esc(p.label || p.name)}</span>` + (p.kind === "number"
      ? `<div class="r2 sl-p"><input type="range" data-param="${esc(p.name)}" min="${p.min}" max="${p.max}" step="${p.step}" value="${p.value}" /><input type="number" data-param="${esc(p.name)}" step="any" value="${p.value}" title="${esc(p.unit || "")}" /></div>`
      : p.kind === "bool" ? `<label><input type="checkbox" data-param="${esc(p.name)}" ${p.value ? "checked" : ""} /> on</label>`
      : `<select data-param="${esc(p.name)}">${p.choices.map((c) => opt(String(c), String(c), String(p.value))).join("")}</select>`) + `</div>`).join("")
      + `<p class="sl-tip">These are the model's own sliders. Let go and it rebuilds and checks again.</p>`;
    if (R) {
      const o = R.overall, cls = o.safetyFactor >= 3 ? "good" : o.safetyFactor >= 1.5 ? "ok" : "bad";
      h += `<h4>Result</h4><div class="sl-big ${cls}"><b>${o.safetyFactor >= 999 ? "999+" : fmt(o.safetyFactor, 2)}</b><span>times stronger than this load needs.<br>${esc(o.verdict)}</span></div>
        <table><tr><td>Breaks at about</td><td class="n">${fmt(o.breakLoadN)} N (${fmt(o.breakLoadN / 9.81)} kg)</td></tr>
        <tr><td>Bends under ${fmt(o.loadN)} N</td><td class="n">${o.deflectionMm} mm</td></tr>
        <tr><td>Weight</td><td class="n">${o.massG} g</td></tr>
        <tr><td>Goes first by</td><td>${esc(o.breaksFirstBy || "")}</td></tr>
        <tr><td>Layers along X / Y / Z</td><td class="n">${fmt(R.orientations.x, 2)} / ${fmt(R.orientations.y, 2)} / ${fmt(R.orientations.z, 2)}</td></tr></table>`;
      if (R.gearMesh) { const G = R.gearMesh; h += `<h4>Gear mesh</h4><ul><li><b>${esc(G.gear)} + ${esc(G.with)}</b>: ${G.tangentialN} N along the teeth, ${G.radialN} N pushing the gears apart.</li>${G.teeth.map((t) => `<li>${esc(t.part)} tooth root: ${t.toothRootMPa} MPa, <span class="${t.safetyFactor >= 1.5 ? "good" : "bad"}">${fmt(t.safetyFactor, 2)} x</span></li>`).join("")}</ul><p class="sl-tip">Tooth numbers are the handbook (Lewis) check. The picture shows the rim, web and hub.</p>`; }
      if (R.weakSpots.length) h += `<h4>Weak spots</h4><ul>${R.weakSpots.map((w, i) => `<li class="go" data-spot="${i}">${esc(w.part)}: ${fmt(w.safetyFactor, 2)} x (${esc(w.by)}, ${w.stressMPa} MPa)</li>`).join("")}</ul>`;
      if (R.interfaces.length) h += `<h4>Where materials meet</h4><ul>${R.interfaces.map((f) => `<li><b>${esc(f.parts.join(" + "))}</b>: ${esc(f.bond)}. <span class="${f.interlock.length ? "bad" : "good"}">${esc(f.verdict)}</span>${f.interlock.length ? `<br><span class="muted">Try: ${f.interlock.map((k) => esc(k.style)).join(", ")} (about ${f.interlockAreaMm2} mm² of key).</span>` : ""}</li>`).join("")}</ul>`;
      if (R.suggestions.length) h += `<h4>Suggestions</h4><ul>${R.suggestions.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
      const rm = R.removal, max = rm?.maxCut || 0;
      h += `<h4>Colour scale</h4><input type="range" data-set="gain" min="1" max="60" step="0.5" value="${lab.gain}" title="Set so red is this part's hardest-worked spot. Slide left to judge it against the material's limit" />
        <h4>Remove unneeded material</h4>
        <input type="range" data-set="cut" min="0" max="${max}" step="0.005" value="${lab.cut}" ${max > 0 ? "" : "disabled"} />
        <div class="sl-cut muted"></div>
        <div class="r"><span>Clean up shape</span><input type="range" data-shape="smooth" min="0" max="4" step="1" value="${lab.shape?.smooth || 0}" title="Fills ragged pockets and rounds the carved surfaces into smoother, more flowing pieces" /></div>
        <div class="r"><span>Same both sides</span><select data-shape="mirror">${opt("", "Off", lab.shape?.mirror || "")}${opt("x", "Left and right (X)", lab.shape?.mirror || "")}${opt("y", "Front and back (Y)", lab.shape?.mirror || "")}${opt("z", "Top and bottom (Z)", lab.shape?.mirror || "")}</select></div>
        <div class="foot"><button class="sl-b" data-do="refine" title="Remove a little, re-check, repeat: finds much more than one pass can">${rm?.refined ? "Find more again" : "Find more to remove"}</button><button class="sl-b" data-do="verify">Check this cut</button><button class="sl-b go" data-do="apply">Apply to model</button></div>
        <div class="sl-ver"></div>`;
      if (R.materials) h += `<h4>Same shape, other materials (click to use)</h4><table><tr><th>Material</th><th class="n">Safety</th><th class="n">Bends mm</th><th class="n">g</th></tr>${R.materials.map((m) => `<tr class="pick${m.id === lab.parts[0].material ? " cur" : ""}" data-use="${m.id}"><td>${esc(m.name)}</td><td class="n ${m.safetyFactor >= 1.5 ? "" : "bad"}">${fmt(m.safetyFactor, 2)}</td><td class="n">${m.deflectionMm}</td><td class="n">${m.massG}</td></tr>`).join("")}</table>`;
      h += `<p class="muted" style="font-size:11px;margin-top:10px">${R.grid.solidCubes} cubes of ${R.grid.cubeMm} mm. ${esc(R.grid.note)}.</p>`;
    } else h += `<p class="muted">Choose the material, say where it is held and pushed, then check. Drag to turn the model, scroll to zoom.</p>`;
    lab.log ||= store.get().log || [];
    h += `<h4>Run log</h4><div class="r"><span>Run note</span><input type="text" data-runnote value="${esc(lab.runNote)}" placeholder="saved with the next check" /></div>`
      + (lab.log.length ? `<ul>${lab.log.slice(-5).reverse().map((e) => `<li>${esc(e.line)}</li>`).join("")}</ul><div class="foot"><button class="sl-b" data-do="savelog" title="Every check so far, as a file">Save log (${lab.log.length})</button></div>` : `<p class="sl-tip">Each check is logged here with its load, materials, tags and notes.</p>`);
    side.innerHTML = h;
    for (const el of side.querySelectorAll("[data-tags]")) el.addEventListener("change", () => { const p = lab.parts[+el.dataset.tags]; p.tags = [...new Set([...el.value.split(/[,;]/).map((t) => t.trim().toLowerCase()).filter(Boolean), ...(p.gear ? ["gear"] : [])])]; saveMarks(); });
    for (const el of side.querySelectorAll("[data-note]")) el.addEventListener("change", () => { lab.parts[+el.dataset.note].note = el.value.trim() || null; saveMarks(); });
    side.querySelector("[data-runnote]")?.addEventListener("change", (ev) => { lab.runNote = ev.target.value.trim(); });
    paintCut(); sync(); paintFocus();
    for (const el of side.querySelectorAll("[data-param]")) {
      const name = el.dataset.param, twin = el.type === "range" ? el.parentNode.querySelector('input[type="number"]') : null;
      if (twin) el.addEventListener("input", () => { twin.value = el.value; });
      el.addEventListener("change", () => {
        if (lab.busy) return;
        const p = lab.params.find((q) => q.name === name), v = el.type === "checkbox" ? el.checked : p.kind === "number" ? parseFloat(el.value) : typeof p.value === "number" ? +el.value : el.value;
        if (p.kind === "number" && !Number.isFinite(v)) return;
        turn(name, v).catch(fail);
      });
    }

    for (const el of side.querySelectorAll("[data-mat]")) el.addEventListener("change", () => {
      if (el.dataset.mat === "all") { if (!el.value) return; for (const p of lab.parts) p.material = el.value; } else lab.parts[+el.dataset.mat].material = el.value;
      go();
    });
    for (const el of side.querySelectorAll("[data-set]")) {
      const k = el.dataset.set;
      if (k === "gain") el.addEventListener("input", () => { lab.gain = +el.value; lab.gainSet = true; sync(); });
      else if (k === "cut") {
        el.addEventListener("input", () => { lab.cut = +el.value; lab.verify = null; paintCut(); view.set(lab.view, lab.gain, lab.cut); carveSoon(); });
        el.addEventListener("change", () => setCut(lab.cut).then(paintCut, fail));
      } else el.addEventListener("change", () => {
        const v = el.value;
        if (k === "hold" || k === "load") { if (v !== "spot") s[k] = v === "auto" ? null : { side: v }; }
        else if (k === "dir") { if (v !== "aimed") { s.dir = v === "auto" ? null : v; s.force = null; } }
        else if (k === "weight") s.weight = Math.max(0.001, parseFloat(v) || 1);
        else if (k === "newtons") s.newtons = Math.max(0.1, parseFloat(v) || 50);
        else if (k === "torque") s.torque = Math.max(0.001, parseFloat(v) || 500);
        else if (k === "gear") { s.gear = v; s.gearWith = null; }
        else s[k] = v;
        go();
      });
    }
    for (const el of side.querySelectorAll("[data-shape]")) el.addEventListener("change", () => {
      if (lab.busy) return;
      const next = { smooth: lab.shape?.smooth || 0, mirror: lab.shape?.mirror || null, [el.dataset.shape]: el.dataset.shape === "smooth" ? +el.value : el.value || null };
      setShape(next).then(() => { view.setResult(lab.result.fields, lab.result.report, lab.parts, lab.setup.kind); paint(); carveSoon(); }, fail);
    });
    for (const el of side.querySelectorAll("[data-kind]")) el.addEventListener("click", () => { if (s.kind !== el.dataset.kind) { s.kind = el.dataset.kind; go(); } });
    for (const el of side.querySelectorAll("[data-arm]")) el.addEventListener("click", () => { ui.armed = el.dataset.arm; paintHint(); });
    for (const el of side.querySelectorAll("[data-spot]")) el.addEventListener("click", () => { lab.focus = { key: `weak:${el.dataset.spot}` }; paintFocus(); });
    for (const el of side.querySelectorAll("[data-use]")) el.addEventListener("click", () => { for (const p of lab.parts) p.material = el.dataset.use; go(); });
    const act = { go, savelog: async () => { lab.host.download(`${lab.host.modelName?.() || "model"}-strength-log.json`, JSON.stringify(lab.log, null, 1), "application/json"); }, refine: async () => { await refine(0.6, progress); progress(1); view.setResult(lab.result.fields, lab.result.report, lab.parts, lab.setup.kind); paint(); carveSoon(); },
      verify: async () => { await setCut(lab.cut, { verify: true, onProgress: progress }); progress(1); paintCut(); },
      apply: async () => { progress(0.3, "Taking the material out"); const r = await applyCut(); progress(1); lab.host.setStatus("ok", `Strength Lab removed ${r.removedPct}% (${r.savedG} g). Ctrl+Z puts it back.`); close(); } };
    for (const el of side.querySelectorAll("[data-do]")) el.addEventListener("click", () => { if (!lab.busy) act[el.dataset.do]().catch(fail); });
  }
  function paintCut() {
    const el = side.querySelector(".sl-cut"), R = lab.result?.report;
    if (!el || !R?.removal) return;
    const rm = R.removal, pct = Math.round(lab.cut * 1000) / 10, total = R.overall.massG;
    el.innerHTML = rm.maxCut > 0
      ? `${lab.cut > 0 ? `Removes <b>${pct}%</b> (about ${fmt(total * lab.cut)} g of ${total} g).` : "Slide to take away the material doing the least work."} <span class="muted">Up to ${Math.round(rm.maxCut * 100)}% ${rm.refined ? "found by removing and re-checking" : "from one pass: Find more to remove goes further"}.</span>`
      : `Nothing can go without cutting the load path yet: try Find more to remove.`;
    const v = side.querySelector(".sl-ver");
    if (v) v.innerHTML = !lab.verify ? "" : lab.verify.ok
      ? `<span class="${lab.verify.safetyFactor >= 1.5 ? "good" : "bad"}">With this cut: ${fmt(lab.verify.safetyFactor, 2)} x the load, bends ${lab.verify.deflectionMm} mm (${lab.verify.stiffnessLostPct}% less stiff).</span>`
      : `<span class="bad">${esc(lab.verify.why)}</span>`;
    const rmBtn = side.querySelector('[data-do="apply"]'); if (rmBtn) rmBtn.disabled = !(lab.cut > 0);
    const vb = side.querySelector('[data-do="verify"]'); if (vb) vb.disabled = !(lab.cut > 0);
  }
  ui.paint = paint; ui.go = go;
  return ui;
}

function ensure(host, fresh) {
  lab.host = host;
  lab.run ||= makeRunner();
  if (fresh || !lab.parts.length || !lab.setup) { for (const p of lab.parts) p.solid?.delete?.(); lab.parts = readParts(host); lab.setup = defaultSetup(); lab.result = null; lab.cut = 0; lab.verify = null; lab.used = null; lab.gainSet = false; lab.gain = 1; lab.focus = null; lab.params = null; lab.grid = null; lab.shape = null; }
}

// A person opens it from the Toolbox.
export async function open(host) {
  if (!host.hasModel()) { host.setStatus("warn", "Strength Lab needs a model: build one first."); return; }
  ensure(host, true);
  if (!lab.parts.length) { host.setStatus("warn", "Strength Lab could not read the model's surface."); return; }
  lab.ui = buildWindow();
  lab.ui.show();
  lab.ui.go();
}

// An assistant asks. Everything is optional: with nothing given it checks the model as PLA, held at one end of
// its longest side and pushed 50 N at the other. Returns the report (plain JSON); the window shows the same.
//   materials: { "*": "petg", hinge: "tpu95" } | "petg"      hold / load: a region (see src/strength.js)
//   load also takes dir ("-z" or [x,y,z]) and newtons, or force [fx,fy,fz], or weightKg (+ down "-z"): a weight hanging there
//   layers "x|y|z", free ["a|b"], keep region, detail "quick|normal|fine"
//   refine true | fraction (remove and re-check up to that much), cut 0..1, verify, apply
//   smooth 0..4 and mirror "x|y|z": a cleaner carved shape (pockets filled, surfaces rounded, the same on both sides)
//   focus: a part name | "weak" | "joint" | [x,y,z] | { at, r }: zoom there, the rest see-through (false = whole model)
//   show (default true): open the window so the person sees it, view "stress|materials", gain
//   picture (default true with show): the heat map as a PNG in the reply (png, base64), from "iso|front|top|..." 
export async function agent(host, args = {}) {
  if (args.list === "materials") return { ok: true, ...materialTable() };
  if (!host.hasModel()) throw new Error("nothing built: set_code or build first");
  const changedModel = args.reuse !== true;
  ensure(host, changedModel && !args.keepSetup);
  if (!lab.parts.length) throw new Error("could not read the model's surface");
  const unknown = [];
  const setMat = (p, v) => { const id = materialById(v)?.id || matchMaterial(v); if (id) p.material = id; else unknown.push(String(v)); };
  if (typeof args.materials === "string") for (const p of lab.parts) setMat(p, args.materials);
  else if (args.materials) {
    if (args.materials["*"]) for (const p of lab.parts) setMat(p, args.materials["*"]);
    for (const [name, v] of Object.entries(args.materials)) { if (name === "*") continue; const p = lab.parts.find((q) => q.name === name); if (!p) throw new Error(`there is no part named "${name}" (the parts are: ${lab.parts.map((q) => q.name).join(", ")})`); setMat(p, v); }
  }
  if (unknown.length) throw new Error(`unknown material ${unknown.map((u) => `"${u}"`).join(", ")}. The ids are: ${MATERIALS.map((m) => m.id).join(", ")}`);
  const s = lab.setup;
  if (args.hold !== undefined) s.hold = typeof args.hold === "string" ? { side: args.hold } : args.hold;
  if (args.load !== undefined) {
    const { dir, newtons, force, ...region } = typeof args.load === "string" ? { side: args.load } : args.load || {};
    s.load = Object.keys(region).length ? region : null;
    const { weightKg, down, gear, with: gearWith, torqueNmm: tq, torqueNm, ...where } = region;
    s.load = Object.keys(where).length ? where : null;
    if (gear != null) { s.kind = "gear"; s.gear = String(gear); s.gearWith = gearWith != null ? String(gearWith) : null; s.torque = +(tq ?? (torqueNm != null ? torqueNm * 1000 : s.torque)); s.torqueUnit = "Nmm"; s.force = null; if (args.hold === undefined) s.hold = null; }
    else if (weightKg) { s.kind = "weight"; s.weight = +weightKg; s.unit = "kg"; s.down = down || (typeof dir === "string" ? dir : "-z"); s.force = null; }
    else { s.kind = "push"; if (force) { s.force = force; s.newtons = Math.hypot(...force); } else { s.force = null; if (dir !== undefined) s.dir = dir; if (newtons) s.newtons = +newtons; } }
  }
  for (const k of ["layers", "free", "keep", "detail", "pitch"]) if (args[k] !== undefined) s[k] = args[k];
  // annotate: { partName: { tags: ["hinge"], note: "..." } } adds to what the code says; note: a line for this run's log
  if (args.annotate) {
    for (const [name, v] of Object.entries(args.annotate)) {
      const p = lab.parts.find((q) => q.name === name); if (!p) throw new Error(`annotate: there is no part named "${name}" (the parts are: ${lab.parts.map((q) => q.name).join(", ")})`);
      if (v?.tags) p.tags = [...new Set([...p.tags, ...[].concat(v.tags).map((t) => String(t).trim().toLowerCase()).filter(Boolean)])];
      if (v?.note !== undefined) p.note = v.note ? String(v.note) : null;
    }
    saveMarks();
  }
  if (args.note !== undefined) lab.runNote = String(args.note || "");
  if (s.detail && !DETAIL[s.detail]) throw new Error('detail is "quick", "normal" or "fine"');
  if (args.smooth !== undefined || args.mirror !== undefined) lab.shape = { smooth: Math.max(0, Math.min(4, +(args.smooth ?? lab.shape?.smooth ?? 0) || 0)), mirror: args.mirror === undefined ? lab.shape?.mirror || null : args.mirror || null };
  if (args.focus !== undefined) {
    const f = args.focus, pi = typeof f === "string" ? lab.parts.findIndex((p) => p.name === f) : -1;
    if (!f) lab.focus = null;
    else if (pi >= 0) lab.focus = { key: `part:${pi}` };
    else if (f === "weak" || f === "joint") lab.focus = { key: `${f}:0` };
    else if (Array.isArray(f) || Array.isArray(f.at)) lab.focus = { key: "spot", at: Array.isArray(f) ? f : f.at, r: +f.r || 0 };
    else throw new Error(`focus is a part name (${lab.parts.map((p) => p.name).join(", ")}), "weak", "joint", [x, y, z], { at, r } or false`);
  }
  if (args.view) lab.view = args.view === "materials" ? "materials" : "stress";
  if (args.gain) { lab.gain = Math.max(1, Math.min(60, +args.gain)); lab.gainSet = true; }
  const show = args.show !== false;
  if (show && !lab.ui) lab.ui = buildWindow();
  const prog = lab.ui?.progress;
  let report = await analyse(prog);
  const out = {};
  if (args.refine) { out.refineCurve = await refine(typeof args.refine === "number" ? Math.min(0.85, args.refine) : 0.6, prog); report = lab.result.report; }
  if (args.cut != null) { const r = await setCut(+args.cut, { verify: !!args.verify, onProgress: prog }); report = r.report; if (r.verify) out.cutVerified = r.verify; }
  prog?.(1);
  if (lab.ui) { lab.ui.show(); if (lab.cut > 0) await lab.ui.carveNow(); }
  if (lab.ui && args.picture !== false && !args.apply) {
    if (args.from && !lab.ui.view.aim(String(args.from))) throw new Error('from is "iso", "iso-back", "front", "back", "left", "right", "top" or "bottom"');
    out.png = lab.ui.view.picture().split(",")[1];
  }
  if (args.apply) { out.applied = await applyCut(); lab.ui?.close(); }
  return { ...report, ...out, log: (lab.log || []).slice(-5).map(({ line, ...e }) => e), window: lab.ui ? "open: take a screenshot to see the heat map" : "closed",
    next: "strength_check again with other materials / hold / load / layers, refine: true to find removable material, cut + verify to price a cut, apply: true to take it out. list: \"materials\" gives the table." };
}

// What get_state says while a result is in hand.
export function summary() {
  const R = lab.result?.report;
  if (!R) return null;
  return { safetyFactor: R.overall.safetyFactor, verdict: R.overall.verdict, breakLoadN: R.overall.breakLoadN, materials: lab.parts.map((p) => `${p.name}: ${p.material}`), cut: lab.cut, windowOpen: !!lab.ui };
}
export const isOpen = () => !!lab.ui;
export function closeWindow() { lab.ui?.close(); }

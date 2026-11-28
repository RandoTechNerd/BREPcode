// The kernel, off the main thread.
//
// The page compiles the DSL tree into a PartHistory (cheap — a feature list),
// serializes it with ph.toJSON(), and posts the string here. This worker
// rebuilds the history with fromJSON(), runs it (the expensive part that used
// to freeze the whole app), and posts back each solid's FACE buffers for the
// page to adopt. The solids stay alive HERE so exports (STL, faceted STEP)
// can be produced on demand without another build.
//
// Deliberately dependency-light: module workers don't see the page's import
// map, so nothing here may import "three" or any bare specifier. The kernel
// bundle is self-contained and the small amount of matrix work rides on the
// kernel's own objects.
//
// NB build-site.mjs rewrites the /node_modules path below for the static
// site, exactly as it does for every other viewer file.
import { adoptHistory, featureTimestamps, countRebuilt } from "../src/rehistory.js";
import { runEngine, solidsToSTL, EngineRefusal } from "../src/engine.js";
import { trianglesStep } from "../src/facetstep.js";
import { splitHistory, mergeOutputs } from "../src/partsplit.js";
import { meshSliced } from "../src/step2code-mesh.js";
import { primCandidate } from "../src/step2code-prim.js";
import { kernelBodies, freeBodies, unionAll, measure, bestMatch, placeInstances, nearestByBox, solidStep, solidStl, summarize, coverage, fileSide, boxUnion, SAME_SHAPE, CLOSE_MIN } from "../src/step2code-verify.js";

// The split engine (src/engine.js): the Rust kernel for exact parts, manifold
// for meshes, this file's JS kernel when either refuses. Both wasm modules are
// loaded on first use, by path, because a module worker has no import map.
// NB build-site.mjs rewrites both paths for the static site; the page can
// point the Rust wasm elsewhere (rustWasmUrl) on a host that can't serve 13 MB
// from the app folder, as brepcode.com already does for replicad.
const PARAMS = new URLSearchParams(self.location?.search || "");
// The JS kernel (9 MB of script) is imported, not a static import: as one,
// nothing in this file ran until it had downloaded and parsed, so the wasm
// kernels' downloads below waited a second or more behind it on a first visit.
let partHistoryLoad = null;
const getPartHistory = () => (partHistoryLoad ??= import("/node_modules/brep-io-kernel/dist-kernel/brep-kernel.js")
  .then((m) => m.PartHistory)
  .catch((e) => { partHistoryLoad = null; throw e; }));
let rustKernel = null;         // the load promise, once started
let rustModule = null;         // set when the load has finished
let rustFailure = null;        // set when it failed: not retried this session
// a STEP file's own bodies, kept from "step2code" for its "step2codeSlices"
let stepBodies = null;
function dropStepBodies(rust) {
  if (!stepBodies) return;
  try { freeBodies(rust, stepBodies.kernel); } catch { /* gone */ }
  stepBodies = null;
}
// A throwaway Rust kernel for STEP -> code's CLOSE candidates (stair layers,
// a mesh's slices): ragged outlines, and one that traps the wasm
// ("unreachable") leaves that instance's solid registry unusable, which must
// not be the instance every later build runs on. A trap drops it; the next
// close candidate gets a fresh one.
let sliceKernels = 0, isoRust = null;
async function isoKernel(wasmUrl) {
  if (!isoRust) {
    const mod = await import(`/vendor/brep-kernel-rust/brep_kernel.js?close=${++sliceKernels}`);
    await mod.default({ module_or_path: wasmUrl || PARAMS.get("rust") || new URL("/vendor/brep-kernel-rust/brep_kernel_bg.wasm", self.location.href) });
    isoRust = mod;
  }
  return isoRust;
}
const trapped = (e) => { if (/unreachable|RuntimeError|memory access/i.test(String(e?.message || e))) isoRust = null; };
// The compiled Rust module, kept so helper workers (the website's parts pool)
// instantiate it instead of downloading and compiling 16 MB each.
let rustWasmModule = null;
let rustWaitCancel = null;   // stops a build that is waiting for the kernel's download
// ?rustEarly=1: the page began downloading and compiling the Rust kernel in
// its <head>, long before this worker existed, and posts the compiled module
// here when it is in (op "rustModule"). Waiting for that copy is the point:
// fetching another would split the line with the one already half way down.
// The page posts null if its own download failed, and this worker fetches.
let earlyRustGot = null;
const earlyRust = PARAMS.get("rustEarly") === "1" && PARAMS.get("helper") !== "1"
  ? new Promise((resolve) => { earlyRustGot = resolve; }) : null;
async function compileRust(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`the Rust kernel didn't download (HTTP ${res.status})`);
  // compileStreaming wants application/wasm, which not every host sends
  if (WebAssembly.compileStreaming && /wasm/.test(res.headers.get("content-type") || "")) {
    return WebAssembly.compileStreaming(res);
  }
  return WebAssembly.compile(await res.arrayBuffer());
}
function loadRust(wasmUrl) {
  if (rustFailure) return Promise.reject(rustFailure);
  rustKernel ??= (async () => {
    const url = wasmUrl || PARAMS.get("rust") || new URL("/vendor/brep-kernel-rust/brep_kernel_bg.wasm", self.location.href).href;
    const [mod, module] = await Promise.all([import("/vendor/brep-kernel-rust/brep_kernel.js"),
      rustWasmModule || (earlyRust ? earlyRust.then((m) => m || rustWasmModule || compileRust(url)) : compileRust(url))]);
    rustWasmModule = module;
    await mod.default({ module_or_path: module });
    rustModule = mod;
    // builds that ran on the JS kernel while this downloaded can now be redone
    self.postMessage({ rustReady: true });
    return mod;
  })().catch((e) => {
    // Remember it. A host that can't serve the 13 MB wasm would otherwise
    // re-fetch it, fail and warn on every single build.
    rustFailure = e instanceof Error ? e : new Error(String(e));
    console.warn("[kw] Rust kernel unavailable for this session; the JS kernel builds everything:", rustFailure.message);
    throw rustFailure;
  });
  return rustKernel;
}
// SMLib (from NVIDIA's open-source usd-brep) as WebAssembly: the kernel the
// desktop alpha runs as a native addon, here for the website. The kernel
// picker's "nvidia" asks for it, and only then is it downloaded (4.4 MB, 1.2
// MB brotli; vendor/brep-kernel-smlib, staged by build-smlib-wasm.mjs). It
// runs behind the desktop's own adapter (native/nvidia-kernel/adapter.cjs),
// so it names faces exactly as the desktop does, and whatever it refuses goes
// on to the Rust kernel, as in desktop/kernel-host.cjs.
//
// wasm memory grows and never shrinks, so after a heavy model (a few hundred
// MB of heap) the instance is dropped and the next build starts a fresh one
// from the module already compiled. That is safe between builds: the engine
// keeps no SMLib handles once a build's triangles are out, and the adapter
// frees the last run's solids at the start of the next. Builds go through it
// one at a time for the same reason (the adapter's handles are per instance).
// NB build-site.mjs rewrites both paths below for the static site.
// A helper (below) is one of several instances at once, so it gives its heap
// back sooner.
const HELPER = PARAMS.get("helper") === "1";
const SMLIB_RECYCLE_BYTES = (HELPER ? 384 : 768) * 1024 * 1024;
const SMLIB_FIRST_WAIT_MS = 1200;
let smlibModule = null;     // the compiled WebAssembly.Module, kept across instances
let smlibWrap = null;       // adapter.cjs's wrap()
let smlibLoad = null;       // the load promise of the current instance
let smlibKernel = null;     // { kernel, raw } once loaded
let smlibFailure = null;    // set when it failed to load: not retried this session
let smlibPoisoned = false;  // the instance trapped: never reuse it
let smlibQueue = Promise.resolve();
// adapter.cjs is CommonJS for Node and Electron; here it gets the two things
// its loader asks for. Only wrap() is used, so its addon search never runs.
async function smlibAdapter() {
  const src = await (await fetch(new URL("/native/nvidia-kernel/adapter.cjs", self.location.href))).text();
  const module = { exports: {} };
  const path = { join: (...p) => p.join("/") };
  const require = (id) => {
    if (id === "node:path" || id === "path") return path;
    throw new Error(`adapter.cjs asked for ${id}, which the browser hasn't got`);
  };
  new Function("module", "exports", "require", "__dirname", "process", src)(module, module.exports, require, "", {});
  return module.exports.wrap;
}
function loadSmlib(wasmUrl) {
  if (smlibFailure) return Promise.reject(smlibFailure);
  smlibLoad ??= (async () => {
    const url = wasmUrl || PARAMS.get("smlib") || new URL("/vendor/brep-kernel-smlib/smlib.wasm", self.location.href).href;
    const [{ default: loadApi }, wrap, module] = await Promise.all([
      import("/vendor/brep-kernel-smlib/api.mjs"),
      smlibWrap || smlibAdapter(),
      smlibModule || (async () => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`the SMLib wasm didn't download (HTTP ${res.status})`);
        // compiled AS it downloads; a host that serves it without the wasm
        // content type gets the old download-then-compile
        if (WebAssembly.compileStreaming && /application\/wasm/i.test(res.headers.get("content-type") || "")) {
          try { return await WebAssembly.compileStreaming(res.clone()); } catch { /* below */ }
        }
        return WebAssembly.compile(await res.arrayBuffer());
      })(),
    ]);
    smlibWrap = wrap;
    smlibModule = module;
    const raw = await loadApi({
      instantiateWasm: (imports, done) => { WebAssembly.instantiate(module, imports).then((inst) => done(inst, module)); return {}; },
    });
    // a trap (out of memory, a kernel bug) leaves the instance in an unknown
    // state: note it, so the instance is dropped after this build
    const guarded = {};
    for (const [k, f] of Object.entries(raw)) {
      guarded[k] = (...a) => {
        try { return f(...a); }
        catch (e) { if (e instanceof WebAssembly.RuntimeError) smlibPoisoned = true; throw e; }
      };
    }
    smlibPoisoned = false;
    smlibKernel = { kernel: wrap(guarded), raw };
    self.postMessage({ smlibReady: true });
    return smlibKernel;
  })().catch((e) => {
    smlibFailure = e instanceof Error ? e : new Error(String(e));
    smlibLoad = null;
    console.warn("[kw] SMLib kernel unavailable for this session; the Rust kernel builds instead:", smlibFailure.message);
    throw smlibFailure;
  });
  return smlibLoad;
}
// One SMLib build at a time; the instance is dropped afterwards if it grew
// past SMLIB_RECYCLE_BYTES or trapped.
function runSmlib(json, wasmUrl) {
  const run = smlibQueue.then(async () => {
    const { kernel, raw } = await loadSmlib(wasmUrl);
    try {
      const out = await runEngine(json, { rust: kernel, manifold: loadManifold });
      return { ...out, stats: { ...out.stats, kernel: "nvidia", wasm: true } };
    } finally {
      let heap = 0;
      try { heap = raw.heapBytes(); } catch { smlibPoisoned = true; }
      if (smlibPoisoned || heap > SMLIB_RECYCLE_BYTES) {
        trace(`SMLib instance dropped (${smlibPoisoned ? "it trapped" : `heap ${Math.round(heap / 1048576)} MB`}); the next build starts a fresh one`);
        smlibKernel = null;
        smlibLoad = null;
      }
    }
  });
  smlibQueue = run.catch(() => {});
  return run;
}

// ---- SMLib on every core (the website) -----------------------------------
// One SMLib instance builds one thing at a time, so on the website a model of
// separate parts built as one job: its parts ran end to end, and one part SMLib
// refused (PrintMotor's housing) sent the WHOLE model to the Rust kernel, one
// part after another. Now each part is its own job, SMLib first and the Rust
// kernel for that part alone if SMLib refuses it, and the parts spread over
// helper workers (this same file with ?helper=1, each with its own SMLib
// instance), the way the desktop spreads them over its native hosts.
async function buildPieceSmlib(json, data) {
  try { return await runSmlib(json, data.smlibWasmUrl); }
  catch (e) {
    if (e === smlibFailure) throw e;
    if (!(e instanceof EngineRefusal)) console.warn("[kw] SMLib failed on a part, using the Rust kernel for it:", e);
    const rust = await loadRust(data.rustWasmUrl);
    const out = await runEngine(json, { rust, manifold: loadManifold });
    return { ...out, stats: { ...out.stats, nvidiaRefused: String(e?.message || e).slice(0, 300) } };
  }
}
// A part on the Rust kernel alone (the website's default since 0.13.2). A
// refusal is not caught here: the parent's build falls back as a whole.
// One at a time, like SMLib's queue: the page hands a helper all of its parts
// at once, and two builds interleaving on one kernel instance (runEngine
// awaits between features) tangled its solid registry and the model never
// came back.
let rustQueue = Promise.resolve();
function buildPieceRust(json, data) {
  const run = rustQueue.then(async () => {
    const rust = await loadRust(data.rustWasmUrl);
    return runEngine(json, { rust, manifold: loadManifold });
  });
  rustQueue = run.catch(() => {});
  return run;
}
// How many helpers: a core each, one left for the page, at most four (the
// biggest part sets the time long before then), two on a small-memory device.
function helperCount() {
  const cores = self.navigator?.hardwareConcurrency || 2;
  let n = Math.min(4, Math.max(1, cores - 1));
  const mem = self.navigator?.deviceMemory;
  if (mem && mem < 4) n = Math.min(n, 2);
  return n;
}
let smlibPool = null;       // [{ worker, pending }] once started; false: helpers can't run here
let pieceCache = new Map(); // a part's history (JSON) -> its output, from the last pooled build
let nativePieceCache = new Map(); // the same for the desktop's native kernel hosts
let helperSeq = 0;
function dropPool(reason) {
  if (!smlibPool) return;
  const err = new Error(reason);
  for (const h of smlibPool) {
    for (const [, p] of h.pending) p.reject(err);
    try { h.worker.terminate(); } catch { /* gone */ }
  }
  smlibPool = false;
  console.warn("[kw] SMLib helpers stopped, parts build here one at a time:", reason);
}
// A helper is this file with ?helper=1. It is handed the SMLib module this
// worker already compiled, so a new one is ready in the time it takes to
// instantiate it, not to download and compile 4 MB again: which is what makes
// throwing a busy one away (a cancelled build) cheap.
function spawnHelper(h = { pending: new Map() }) {
  const url = new URL(self.location.href);
  url.searchParams.set("helper", "1");
  h.worker = new Worker(url, { type: "module" });
  h.worker.onmessage = ({ data }) => {
    const p = h.pending.get(data?.id);
    if (!p) return;                           // ready / smlibReady / rustReady: not a reply
    h.pending.delete(data.id);
    if (data.ok) p.resolve(data.out);
    else p.reject(new Error(data.error || "an SMLib helper failed"));
  };
  h.worker.onerror = (ev) => { ev.preventDefault?.(); dropPool(`a helper worker failed: ${ev.message || "error"}`); };
  if (smlibModule) h.worker.postMessage({ op: "smlibModule", module: smlibModule });
  if (rustWasmModule) h.worker.postMessage({ op: "rustModule", module: rustWasmModule });
  return h;
}
// Stop a build that is running on the helpers: every helper with a part in
// hand is thrown away (wasm cannot be interrupted) and replaced at once; the
// idle ones keep going. The build itself then fails as cancelled.
function cancelPool() {
  if (!smlibPool) return;
  for (const h of smlibPool) {
    if (!h.pending.size) continue;
    try { h.worker.terminate(); } catch { /* gone */ }
    const err = Object.assign(new Error("build cancelled"), { cancelled: true });
    for (const [, p] of h.pending) p.reject(err);
    h.pending.clear();
    spawnHelper(h);
  }
}
function getSmlibPool() {
  if (smlibPool !== null) return smlibPool || null;
  const n = helperCount();
  if (n < 2 || typeof Worker === "undefined") { smlibPool = false; return null; }
  try {
    smlibPool = Array.from({ length: n }, () => spawnHelper());
  } catch (e) {
    smlibPool = false;
    console.warn("[kw] no SMLib helpers here:", e?.message || e);
    return null;
  }
  return smlibPool;
}
function helperBuild(h, json, data) {
  const id = ++helperSeq;
  return new Promise((resolve, reject) => {
    h.pending.set(id, { resolve, reject });
    try { h.worker.postMessage({ op: "piece", id, json, kernel: data.kernel === "rust" ? "rust" : "nvidia", smlibWasmUrl: data.smlibWasmUrl, rustWasmUrl: data.rustWasmUrl }); }
    catch (e) { h.pending.delete(id); reject(e); }
  });
}

// The desktop app's NATIVE Rust kernel (desktop/kernel-host.cjs, a separate
// process running the same engine on the kernel compiled to machine code). The
// page passes this worker a MessagePort to it; ?native=1 says one is coming.
// Until the native kernel turns out missing or broken, the 14 MB wasm is not
// even downloaded. The website never sets native=1 and is unchanged.
//
// The page may hand over several ports, one per host in the window's pool
// (desktop/kernel.cjs): a multi-part model builds its parts on all of them at
// once. nativePort is the first, which everything single-shot uses.
const NATIVE_EXPECTED = PARAMS.get("native") === "1";
let nativeNoEdges = false;           // this host's kernel cannot list edges
let nativePort = null;
let nativePorts = [];
let nativeDown = !NATIVE_EXPECTED;   // nothing coming, or the host went away
let nativeWaiters = [];
let nativeSeq = 0;
const nativePending = new Map();
function nativeSettle(port) {
  const w = nativeWaiters;
  nativeWaiters = [];
  for (const r of w) r(port);
}
function setNativePort(ports) {
  for (const p of nativePorts) { try { p.close(); } catch { /* gone */ } }
  nativePorts = ports;
  nativePort = ports[0];
  nativeDown = false;
  const onmessage = ({ data }) => {
    const p = nativePending.get(data?.id);
    if (!p) return;
    // a long build's partial model, on its way (not the reply)
    if (data.progress) { p.onProgress?.(data); return; }
    nativePending.delete(data.id);
    if (data.ok) p.resolve(data);
    // fromHost: the kernel answered "no" (or panicked and caught it); the
    // host itself is fine. An error without it means the host went away.
    else p.reject(Object.assign(new Error(data.error || "native kernel failed"), { refusal: !!data.refusal, fromHost: true, lane: data.lane }));
  };
  for (const port of ports) port.onmessage = onmessage;
  nativeSettle(nativePort);
}
function dropNative(reason) {
  const err = new Error(reason || "the native kernel went away");
  for (const [, p] of nativePending) p.reject(err);
  nativePending.clear();
  for (const p of nativePorts) { try { p.close(); } catch { /* gone */ } }
  nativePorts = [];
  nativePort = null;
  nativeDown = true;
  nativeSettle(null);
  console.warn("[kw] native kernel unavailable, using the wasm kernel:", err.message);
  if (PARAMS.get("engine") !== "js") loadRust().catch(() => { /* recorded in rustFailure */ });
}
// The port, once the page has handed it over (a moment after start-up), or
// null when there is none and the wasm kernel builds.
function nativeKernel() {
  if (nativePort || nativeDown) return Promise.resolve(nativePort);
  return new Promise((resolve) => {
    nativeWaiters.push(resolve);
    setTimeout(() => { if (!nativePort && !nativeDown) dropNative("the native kernel didn't connect in time"); }, 5000);
  });
}
// `slot` picks the host. A part always goes to the same slot, so the host
// that built it last time still has it in its incremental cache.
// Which kernel host builds each piece. Heaviest first, each onto the host with
// the least work so far, so two slow parts never queue behind each other while
// another host sits idle (PrintMotor's weld ring and housing did, 27 s on one
// host). A piece's weight is its feature count plus extra for every boolean,
// which is where the time goes. It only reads the history's shape, never its
// sizes, so turning a dial sends every piece back to the host that already
// holds its features in cache.
function hostSlots(pieces, hosts) {
  const weight = pieces.map((doc) => doc.features.reduce((n, f) => n + (f.type === "B" ? 4 : 1), 0));
  const load = new Array(hosts).fill(0);
  const slots = new Array(pieces.length);
  for (const i of pieces.map((_, i) => i).sort((a, b) => weight[b] - weight[a] || a - b)) {
    const h = load.indexOf(Math.min(...load));
    slots[i] = h;
    load[h] += weight[i];
  }
  return slots;
}

// The desktop's native hosts: runs build(i, host) for every piece over `hosts`
// kernels. (The website's wasm helpers keep the fixed plan above: there it
// measured faster, 5-7 s against 9-17 s, as light parts land first while each
// helper is still warming up.) A guessed weight
// cannot know which parts are slow (PrintMotor's two copper crowns and the lid
// are 3-4 s each, the 26 magnets 40 ms): the fixed plan above queued two of
// them on one host while others sat idle, so a 4-host build took 15 s of a
// 17 s sum. So the parts are handed out as hosts come FREE, heaviest guess
// first, and a slow part only ever holds up its own host.
// `cached(i)` says a part needs no kernel. When only a few parts need one (a
// dial turned), each goes back to the host the fixed plan gives it, where its
// features are still in that host's incremental cache.
async function runOnHosts(pieces, hosts, build, cached = () => false) {
  const todo = pieces.map((_, i) => i).filter((i) => !cached(i));
  for (let i = 0; i < pieces.length; i++) if (cached(i)) await build(i, 0);
  if (!todo.length) return;
  const slots = hostSlots(pieces, hosts);
  if (todo.length <= hosts) { await Promise.all(todo.map((i) => build(i, slots[i]))); return; }
  const weight = (i) => pieces[i].features.reduce((n, f) => n + (f.type === "B" ? 4 : 1), 0);
  todo.sort((a, b) => weight(b) - weight(a) || a - b);
  let next = 0, failed = null;
  await Promise.all(Array.from({ length: Math.min(hosts, todo.length) }, async (_, h) => {
    while (next < todo.length && !failed) {
      const i = todo[next++];
      try { await build(i, h); } catch (e) { failed = failed || e; }
    }
  }));
  if (failed) throw failed;
}

function nativeCall(msg, transfer = [], onProgress = null, slot = 0) {
  const id = ++nativeSeq;
  const port = nativePorts[slot % nativePorts.length] || nativePort;
  return new Promise((resolve, reject) => {
    nativePending.set(id, { resolve, reject, onProgress });
    try { port.postMessage({ ...msg, id }, transfer); }
    catch (e) { nativePending.delete(id); reject(e); }
  });
}

// Start the download now, while the page is still booting, unless the page
// asked for the JS kernel only or the native kernel is coming.
// When SMLib is the kernel picked, it downloads FIRST and the Rust kernel (its
// fallback, 5 MB gzipped against SMLib's 1.6) only once it is in: started
// together they split the line, and SMLib took three times as long to land.
// Anything that needs the Rust kernel sooner (a refusal, an edge lookup)
// still starts it on the spot.
if (HELPER) {
  // a helper only ever builds on SMLib, and its parent hands it the module it
  // already compiled (op "smlibModule"), so it starts nothing here; the Rust
  // kernel loads if a part needs it
} else if (PARAMS.get("engine") !== "js" && !NATIVE_EXPECTED) {
  if (PARAMS.get("kernel") === "nvidia") {
    loadSmlib().catch(() => { /* recorded in smlibFailure */ })
      .finally(() => {
        loadRust().catch(() => { /* recorded in rustFailure */ });
        getPartHistory().catch(() => { /* the build that needs it reports it */ });
      });
  } else loadRust().catch(() => { /* recorded in rustFailure */ });
}
// The JS kernel too, but after SMLib when SMLib is coming: parsing its 9 MB
// holds this thread for most of a second, which is exactly when SMLib wants it
// to finish setting up. A build that needs it sooner asks for it itself.
// Not on the website's Rust default: there the build waits for the Rust kernel,
// and the JS kernel loads only if a model needs it (a refusal, or no Rust).
if (!HELPER && (PARAMS.get("engine") === "js" || NATIVE_EXPECTED)) {
  getPartHistory().catch(() => { /* the build that needs it reports it */ });
}
let manifoldWasm = null;
function loadManifold() {
  manifoldWasm ??= (async () => {
    const Module = (await import("/node_modules/manifold-3d/manifold.js")).default;
    const wasm = await Module();
    wasm.setup();
    return wasm;
  })();
  return manifoldWasm;
}

// Split-engine solids -> the same {name, faces} records extractSolids() sends.
// Copies, because a transferred buffer is gone from this side and the engine
// result stays here for STL export.
function splitPayload(out) {
  const transfer = [];
  const own = (a) => { if (!a) return null; const c = a.slice(); transfer.push(c.buffer); return c; };
  const payload = out.solids.map((s) => ({
    name: s.name, exact: s.exact,
    faces: s.faces.map((f) => ({
      name: f.name, positions: own(f.positions), itemSize: 3,
      normals: own(f.normals), normalSize: 3, index: own(f.index), matrix: null,
    })),
  }));
  return { payload, transfer };
}

// Imported solids can't be cloned (MeshToBrep's ctor throws without a
// geometry), which silently no-ops booleans that use an import as the TOOL.
// Same masquerade patch dsl.js installs on the page — but this worker has its
// own module instances, so it needs its own copy. See FOR-BREP-DEVS.md #4.
const TETRA_STL = [
  "solid t",
  "facet normal 0 0 0", "outer loop", "vertex 0 0 0", "vertex 1 0 0", "vertex 0 1 0", "endloop", "endfacet",
  "facet normal 0 0 0", "outer loop", "vertex 0 0 0", "vertex 0 1 0", "vertex 0 0 1", "endloop", "endfacet",
  "facet normal 0 0 0", "outer loop", "vertex 0 0 0", "vertex 0 0 1", "vertex 1 0 0", "endloop", "endfacet",
  "facet normal 0 0 0", "outer loop", "vertex 1 0 0", "vertex 0 0 1", "vertex 0 1 0", "endloop", "endfacet",
  "endsolid t",
].join("\n");

let clonePatchState = null;
async function ensureImportClonePatch() {
  if (clonePatchState === true || clonePatchState === false) return clonePatchState;
  if (clonePatchState) return clonePatchState;
  clonePatchState = (async () => {
    try {
      const scratch = new (await getPartHistory())();
      const f = await scratch.newFeature("IMPORT3D");
      f.inputParams.fileToImport = TETRA_STL;
      f.inputParams.centerMesh = false;
      await scratch.runHistory({ throwOnFeatureError: true });
      const solid = scratch.scene?.children?.find((o) => o.type === "SOLID");
      if (!solid) return false;
      const MeshToBrep = solid.constructor;
      const BaseSolid = Object.getPrototypeOf(MeshToBrep.prototype)?.constructor;
      if (!BaseSolid || MeshToBrep === BaseSolid || MeshToBrep.__brepscriptCloneSafe) return true;
      const origClone = MeshToBrep.prototype.clone;
      MeshToBrep.prototype.clone = function patchedClone() {
        const realCtor = this.constructor;
        try {
          Object.defineProperty(this, "constructor", { value: BaseSolid, configurable: true, writable: true });
          return origClone.apply(this, arguments);
        } finally {
          try { Object.defineProperty(this, "constructor", { value: realCtor, configurable: true, writable: true }); }
          catch (_) { /* leave masqueraded ctor — still a valid Solid */ }
        }
      };
      MeshToBrep.__brepscriptCloneSafe = true;
      return true;
    } catch (_) {
      return false;
    }
  })();
  clonePatchState = await clonePatchState;
  return clonePatchState;
}

// One build lives at a time, per KEY ("model" for the main build, "cutters"
// for the negatives overlay) — the newest replaces the old, so worker memory
// stays bounded at roughly one scene.
const builds = new Map();

function extractSolids(ph) {
  const solids = (ph.scene?.children || []).filter(
    (o) => o && o.type === "SOLID" && typeof o.toSTL === "function");
  const out = [], transfer = [];
  for (const s of solids) {
    s.updateWorldMatrix?.(true, true);
    const faces = [];
    s.traverse?.((o) => {
      const pa = o?.geometry?.attributes?.position;
      if (o.type !== "FACE" || !o.isMesh || !pa) return;
      // raw buffers + the world matrix: the page applies it exactly the way
      // its old adoptSolid() did, normals included
      const nrm = o.geometry.attributes.normal;
      const idx = o.geometry.index;
      const positions = Float32Array.from(pa.array);
      const normals = nrm ? Float32Array.from(nrm.array) : null;
      const index = idx ? Uint32Array.from(idx.array) : null;
      transfer.push(positions.buffer);
      if (normals) transfer.push(normals.buffer);
      if (index) transfer.push(index.buffer);
      faces.push({
        name: typeof o.name === "string" ? o.name : "",
        positions, itemSize: pa.itemSize,
        normals, normalSize: nrm?.itemSize ?? 3,
        index,
        matrix: o.matrixWorld?.elements ? Array.from(o.matrixWorld.elements) : null,
      });
    });
    out.push({ name: typeof s.name === "string" ? s.name : "", faces });
  }
  return { solids, payload: out, transfer };
}

// The kernel's STEP writer, located the same way viewer/exporters.js locates it
// on the page: it's compiled into the bundle but not re-exported from the public
// entry, and we don't modify kernel files. Duplicated here rather than shared
// because the solids live in this thread now — exporting from the page would
// mean shipping every face back just to write a file.
//
// NB build-site.mjs rewrites the /node_modules prefix below.
let kernelStep = null;
async function loadGenerateSTEP() {
  if (kernelStep) return kernelStep;
  const mainUrl = "/node_modules/brep-io-kernel/dist-kernel/brep-kernel.js";
  const mainSrc = await (await fetch(mainUrl)).text();
  const chunkName = mainSrc.match(/\.\/(PartHistory-[\w-]+\.js)/)?.[1];
  if (!chunkName) throw new Error("Couldn't locate the kernel's exporter chunk.");
  const chunk = await import(`/node_modules/brep-io-kernel/dist-kernel/${chunkName}`);
  for (const v of Object.values(chunk)) {
    if (typeof v !== "function") continue;
    if (v.name === "generateSTEP" || String(v).includes("ISO-10303")) {
      kernelStep = v;
      return v;
    }
  }
  throw new Error("STEP exporter not found in this kernel version.");
}

// ?debug=1 on the worker's own URL (set by the page) turns on the narration. A
// build that never returns leaves no stack behind — the running commentary is
// the only way to see which stage it stopped at.
const DEBUG = /(^|[?&])debug=1/.test(self.location?.search || "");
const trace = (s) => { if (DEBUG) console.log(`[kw] ${s}`); };
trace("module evaluated");

// Announce readiness rather than letting the page post blind. A message sent in
// the same tick as `new Worker(...)` can be dropped on the floor — no error, no
// reply, a build that simply never comes back — so the page holds everything
// until this arrives. Sent last, once the handler below is really installed.
self.onmessage = async ({ data, ports }) => {
  const { id, op } = data || {};
  trace(`message: ${op} #${id}`);
  try {
    // compile's edge lookup (fillet/chamfer edges: "z", "top", ...): the
    // partial history, every solid's named edges with points along them. On
    // the desktop's native Rust kernel when it can list them (it holds the
    // model already), else the wasm one. NVIDIA's adapter never can.
    if (op === "edges") {
      if (!nativeNoEdges && await nativeKernel()) {
        try {
          const r = await nativeCall({ op: "edges", json: data.json });
          self.postMessage({ id, ok: true, solids: r.solids, native: true });
          return;
        } catch (e) {
          // an addon built before it could, or a host that went away: the
          // wasm kernel from here on. A refusal is the wasm kernel's to repeat.
          if (/no-edge-listing|unknown op/.test(String(e?.message || e))) nativeNoEdges = true;
        }
      }
      const rust = await loadRust(data.rustWasmUrl);
      const out = await runEngine(data.json, { rust, manifold: loadManifold, edges: true });
      self.postMessage({ id, ok: true, solids: out.solids.map((s) => ({ name: s.name, faces: s.faces.map((f) => f.name), edges: s.edges ?? null })) });
      return;
    }
    if (op === "build") {
      trace("build start");
      const key = data.key || "model";
      const engine = data.engine || "auto";
      let fallback = null;
      let fallbackKind = null;
      const postSplit = (out) => {
        builds.set(key, { split: out, json: data.json, solids: out.solids, engine, kernel: data.kernel ?? null });
        const { payload, transfer } = splitPayload(out);
        self.postMessage({
          id, ok: true, solids: payload, engine: out.lane, stats: out.stats,
          incremental: false, rebuilt: out.stats.exactFeatures + out.stats.meshFeatures,
          total: out.stats.exactFeatures + out.stats.meshFeatures, reason: "",
        }, transfer);
      };
      // THE SAME MODEL AGAIN. A comment, a blank line, a renamed variable or a
      // colour leaves the history the kernel is given byte for byte the same;
      // building it again gave the same solids after the same wait. Only an
      // exact result on the same kernel is reused: a mesh or fallback result
      // may be one the next build would better (a kernel still loading).
      {
        const last = builds.get(key);
        if (key === "model" && last?.split && typeof data.json === "string" && last.json === data.json
            && last.engine === engine && last.kernel === (data.kernel ?? null)
            && last.split.lane === "exact" && !last.split.stats?.smlibLoading && !last.split.stats?.printOnly) {
          trace("build reused: same history");
          const { payload, transfer } = splitPayload(last.split);
          self.postMessage({
            id, ok: true, solids: payload, engine: last.split.lane, stats: { ...last.split.stats, reused: true },
            incremental: false, rebuilt: 0,
            total: last.split.stats.exactFeatures + last.split.stats.meshFeatures, reason: "",
          }, transfer);
          return;
        }
      }
      // A model of separate parts (a group()) builds part by part: each one
      // goes to the page the moment it is done, and on the desktop the parts
      // spread over the window's pool of native kernels. Same engine, same
      // features, same result as one whole build (test/partsplit.js).
      const pieces = engine !== "js" ? splitHistory(data.json) : null;
      const t0 = performance.now();
      const postPart = (out, i) => {
        const { payload, transfer } = splitPayload(out);
        self.postMessage({ id, partial: true, part: i, parts: pieces.length, solids: payload, engine: out.lane }, transfer);
      };
      // Desktop: the native kernel first. Its refusal is the same kernel's
      // refusal, so that goes straight to the JS kernel; anything else (the
      // host crashed or was killed) leaves this build to the wasm kernel.
      let nativeRefused = false;
      if (pieces && engine !== "js" && await nativeKernel()) {
        try {
          // a part whose history is unchanged since the last build is not
          // built again (the website's helpers already did this)
          const keys = pieces.map((doc) => `native|${data.kernel || ""}|${JSON.stringify(doc)}`);
          const outs = new Array(pieces.length);
          let reused = 0;
          await runOnHosts(pieces, nativePorts.length || 1, (i, slot) => {
            const hit = nativePieceCache.get(keys[i]);
            if (hit) { reused++; outs[i] = hit; postPart(hit, i); return; }
            return nativeCall({ op: "build", json: JSON.stringify(pieces[i]), kernel: data.kernel }, [], null, slot).then((r) => {
              const out = { lane: r.lane, solids: r.solids, stats: r.stats };
              outs[i] = out;
              postPart(out, i);
            }, (e) => {
              // say WHICH part the kernel refused: "boolean failed at (12, 3, 40)"
              // on a 40-part machine left an assistant doing arithmetic to find it
              if (e && e.refusal && !e.partTagged) {
                try { e.message = `part ${i + 1} of ${pieces.length} (in the order the code lists them): ${e.message}`; e.partTagged = true; } catch { /* a frozen error: leave it */ }
              }
              throw e;
            });
          }, (i) => nativePieceCache.has(keys[i]));
          nativePieceCache = new Map(keys.map((k, i) => [k, outs[i]]));
          const out = mergeOutputs(outs, performance.now() - t0, pieces);
          out.stats.hosts = Math.min(nativePorts.length, pieces.length);
          out.stats.reused = reused;
          trace(`native engine, ${pieces.length} parts on ${out.stats.hosts} hosts: ${out.lane} in ${out.stats.wallMs} ms`);
          postSplit(out);
          return;
        } catch (e) {
          if (e.refusal) {
            if (engine === "split") throw e;
            nativeRefused = true;
            fallback = String(e.message || e).slice(0, 700);
            fallbackKind = "refused";
            trace(`native engine refused a part: ${fallback}`);
          } else if (!e.fromHost && nativePort) {
            dropNative(`native build failed: ${e.message || e}`);
          }
        }
      }
      if (!nativeRefused && engine !== "js" && await nativeKernel()) {
        try {
          // the partial model goes to the page as it grows ({ progressOf },
          // never { id }: that would settle the build early)
          const r = await nativeCall({ op: "build", json: data.json, kernel: data.kernel, progress: !!data.progress }, [],
            (u) => {
              const transfer = u.set.flatMap((s) => [s.positions.buffer, s.indices.buffer]);
              self.postMessage({ progressOf: id, set: u.set, remove: u.remove, done: u.done, total: u.total }, transfer);
            });
          trace(`native engine: ${r.lane} (${r.stats.exactMs} ms exact, ${r.stats.meshMs} ms mesh)`);
          postSplit({ lane: r.lane, solids: r.solids, stats: r.stats });
          return;
        } catch (e) {
          if (e.refusal) {
            if (engine === "split") throw e;
            nativeRefused = true;
            fallback = String(e.message || e).slice(0, 700);
            fallbackKind = "refused";
            trace(`native engine refused: ${fallback}`);
          } else if (!e.fromHost && nativePort) {
            dropNative(`native build failed: ${e.message || e}`);
          }
          // else: the kernel errored rather than refused; the wasm lane below
          // gets its own try, as it did before there was a native one
        }
      }
      // The website (or a desktop whose native kernel went away): "nvidia"
      // is SMLib's WebAssembly build, then the Rust kernel for what it
      // refuses. auto doesn't wait for its download (the Rust kernel builds
      // meanwhile and the page rebuilds when it lands); split does.
      let smlibNote = null;
      if (!nativeRefused && engine !== "js" && data.kernel === "nvidia" && !nativePort) {
        // A first build that arrives while SMLib is still landing waits a
        // moment for it: a build on the JS kernel meanwhile costs a second and
        // a half on this thread and pushes SMLib's own model later still.
        // Under the page's cancel threshold (CANCEL_WORTH_IT_MS), so an edit
        // made meanwhile never kills the worker over it.
        if (engine === "auto" && !smlibKernel && !smlibFailure && smlibLoad) {
          await Promise.race([smlibLoad.catch(() => {}), new Promise((r) => setTimeout(r, SMLIB_FIRST_WAIT_MS))]);
        }
        if (engine === "auto" && !smlibKernel && !smlibFailure) {
          loadSmlib(data.smlibWasmUrl).catch(() => {});
          smlibNote = { smlibLoading: true };
        } else if (smlibFailure) {
          smlibNote = { nvidiaRefused: `the SMLib kernel didn't load: ${smlibFailure.message}`.slice(0, 300), smlibUnavailable: true };
        } else {
          try {
            if (pieces && pieces.length > 1) {
              const pool = getSmlibPool();
              // the page may stop this build with op "cancel" (see cancelPool)
              if (pool) self.postMessage({ pooledOf: id });
              const outs = new Array(pieces.length);
              // A part whose history is exactly what it was last build is not
              // built again: a dial on the lid leaves the other 31 motor parts
              // as they were. One build's worth is kept, so it costs one model.
              const keys = pieces.map((doc) => JSON.stringify(doc));
              let reused = 0;
              const one = async (i, h) => {
                const hit = pieceCache.get(keys[i]);
                if (hit) reused++;
                outs[i] = hit ?? (h ? await helperBuild(h, pieces[i], data) : await buildPieceSmlib(pieces[i], data));
                postPart(outs[i], i);
              };
              if (pool) {
                const slots = hostSlots(pieces, pool.length);
                await Promise.all(pieces.map((_, i) => one(i, pool[slots[i]])));
              } else {
                for (let i = 0; i < pieces.length; i++) await one(i, null);
              }
              pieceCache = new Map(keys.map((k, i) => [k, outs[i]]));
              const out = mergeOutputs(outs, performance.now() - t0, pieces);
              out.stats = { ...out.stats, kernel: "nvidia", wasm: true, hosts: pool ? Math.min(pool.length, pieces.length) : 1, reused };
              trace(`SMLib engine, ${pieces.length} parts on ${out.stats.hosts} helpers: ${out.lane} in ${out.stats.wallMs} ms`);
              postSplit(out);
              return;
            }
            const out = await runSmlib(data.json, data.smlibWasmUrl);
            trace(`SMLib engine: ${out.lane} (${out.stats.exactMs} ms exact, ${out.stats.meshMs} ms mesh)`);
            postSplit(out);
            return;
          } catch (e) {
            if (e?.cancelled) throw e;           // the page moved on: say so, build nothing else
            if (!(e instanceof EngineRefusal) && e !== smlibFailure) console.warn("[kw] SMLib kernel failed, using the Rust kernel:", e);
            smlibNote = { nvidiaRefused: String(e?.message || e).slice(0, 300), smlibUnavailable: e === smlibFailure || undefined };
            trace(`SMLib engine refused: ${smlibNote.nvidiaRefused}`);
          }
        }
      }
      // auto never waits for the kernel download: until it lands, the JS
      // kernel builds (and the badge says so). split waits, by definition.
      // The website waits for the Rust kernel rather than building on the JS
      // one while it downloads. The JS build cost a phone (and OrcaSlicer's
      // tab) its CPU right when the kernel wanted it, the worker could not
      // switch until that build finished, and on some models (cartorgb) the
      // JS kernel failed outright, leaving the page on its error even after
      // Rust arrived. The wait shows as a pooled build, so the page stops it
      // in place (op "cancel") instead of killing the worker and the download.
      // The JS kernel stays the fallback for a refusal or a kernel that
      // cannot load at all. The desktop (native kernel) is unchanged.
      if (engine === "auto" && !rustModule && !rustFailure && !nativeRefused && !NATIVE_EXPECTED && !smlibNote?.smlibLoading) {
        self.postMessage({ pooledOf: id });
        try {
          await Promise.race([
            loadRust(data.rustWasmUrl),
            new Promise((_, no) => { rustWaitCancel = () => no(Object.assign(new Error("build cancelled"), { cancelled: true })); }),
          ]);
        } catch (e) {
          if (e?.cancelled) throw e;            // the page moved on
          // failed to load: rustFailure is set and the JS kernel builds below
        } finally { rustWaitCancel = null; }
      }
      const rustPending = engine === "auto" && !rustModule && !rustFailure;
      if (nativeRefused) {
        // decided above: the JS kernel below builds it
      } else if (engine !== "js" && rustPending) {
        // SMLib still downloading: the Rust kernel waits its turn (see the
        // start-up loads), and this build runs on the JS kernel meanwhile
        if (!smlibNote?.smlibLoading) loadRust(data.rustWasmUrl).catch(() => {});
        fallback = "the Rust kernel is still downloading";
        fallbackKind = "loading";
      } else if (engine !== "js") {
        try {
          const rust = await loadRust(data.rustWasmUrl);
          let out;
          if (pieces && pieces.length > 1 && !nativePort && data.kernel === "rust") {
            // the website on Rust: the parts spread over the helper pool, as
            // they do for SMLib (a refusal anywhere sends the whole model to
            // the JS kernel below, as one build would)
            const pool = getSmlibPool();
            if (pool) self.postMessage({ pooledOf: id });
            for (const h of pool || []) if (rustWasmModule && !h.rustSent) { h.rustSent = true; h.worker.postMessage({ op: "rustModule", module: rustWasmModule }); }
            const outs = new Array(pieces.length);
            const keys = pieces.map((doc) => JSON.stringify(doc));
            let reused = 0;
            const one = async (i, h) => {
              const hit = pieceCache.get(keys[i]);
              if (hit) reused++;
              outs[i] = hit ?? (h ? await helperBuild(h, pieces[i], data) : await runEngine(pieces[i], { rust, manifold: loadManifold }));
              postPart(outs[i], i);
            };
            if (pool) {
              const slots = hostSlots(pieces, pool.length);
              await Promise.all(pieces.map((_, i) => one(i, pool[slots[i]])));
            } else {
              for (let i = 0; i < pieces.length; i++) await one(i, null);
            }
            pieceCache = new Map(keys.map((k, i) => [k, outs[i]]));
            out = mergeOutputs(outs, performance.now() - t0, pieces);
            out.stats = { ...out.stats, hosts: pool ? Math.min(pool.length, pieces.length) : 1, reused };
          } else if (pieces) {
            // one kernel here, so one part after another, but each still
            // reaches the screen as soon as it is built
            const outs = [];
            for (const [i, doc] of pieces.entries()) {
              outs.push(await runEngine(doc, { rust, manifold: loadManifold }));
              postPart(outs[i], i);
            }
            out = mergeOutputs(outs, performance.now() - t0, pieces);
          } else {
            out = await runEngine(data.json, { rust, manifold: loadManifold });
          }
          trace(`split engine: ${out.lane} (${out.stats.exactMs} ms exact, ${out.stats.meshMs} ms mesh)`);
          if (smlibNote) out.stats = { ...out.stats, ...smlibNote };
          postSplit(out);
          return;
        } catch (e) {
          // A refusal is the engine saying "not this model"; the JS kernel
          // below gets it. Anything else (a wasm that failed to load) is
          // also worth a JS attempt in auto mode, but is reported.
          if (e?.cancelled) throw e;             // the page moved on (the parts pool)
          if (engine === "split") throw e;
          fallback = String(e?.message || e).slice(0, 700);
          fallbackKind = e === rustFailure ? "unavailable" : "refused";
          if (!(e instanceof EngineRefusal)) console.warn("[kw] split engine unavailable, using the JS kernel:", e);
          trace(`split engine refused: ${fallback}`);
        }
      }
      // REBUILD ONLY WHAT CHANGED. The history from the last build is already
      // here — it has to be, so exports can be written without rebuilding — and
      // the kernel tracks per-feature dirtiness. Handing the new history to
      // adoptHistory() reuses that instance when the structure is identical and
      // starts fresh when it is not. See src/rehistory.js for what "identical"
      // has to mean; test/incremental.js compares the STL of both paths.
      const prev = builds.get(key);
      const stampsBefore = featureTimestamps(prev?.ph);
      const r = await adoptHistory({
        prev: prev?.ph, prevPlan: prev?.plan, json: data.json, PartHistory: await getPartHistory(),
      });
      const ph = r.ph;
      trace(r.incremental
        ? `adopted: ${r.changed}/${r.total} features changed`
        : `full rebuild (${r.plan.reason})`);
      if ((ph.features || []).some((f) => f?.type === "IMPORT3D")) await ensureImportClonePatch();
      trace("patch done");
      try {
        await ph.runHistory({ throwOnFeatureError: true });
      } catch (e) {
        // A history that threw mid-run is in an unknown state, and reusing it
        // would carry that state into the next build. Drop it so the next
        // attempt starts clean — the error still goes back to the page as the
        // model's own build error, exactly as before.
        builds.delete(key);
        throw e;
      }
      trace("runHistory done");
      const { solids, payload, transfer } = extractSolids(ph);
      trace(`extract done: ${payload.length} solids`);
      builds.set(key, { ph, solids, plan: r.plan });
      // What the KERNEL re-ran, not what the script edited. See countRebuilt().
      const rebuilt = r.incremental
        ? countRebuilt(stampsBefore, featureTimestamps(ph))
        : (ph.features || []).length;
      self.postMessage({
        id, ok: true, solids: payload,
        incremental: r.incremental, rebuilt, total: (ph.features || []).length,
        reason: r.plan?.reason || "", engine: "js", fallback, fallbackKind,
      }, transfer);
      return;
    }
    if (op === "stl") {
      const b = builds.get(data.key || "model");
      if (!b || !b.solids.length) throw new Error("no build to export — build the model first");
      const tol = data.tolerance ?? 6;
      if (b.split) {
        self.postMessage({ id, ok: true, text: solidsToSTL(b.split.solids, tol) });
        return;
      }
      // Same solid naming the page used when it held the solids itself, so the
      // downstream OBJ/3MF converters see exactly the text they always saw.
      const text = b.solids.map((s, i) => s.toSTL(s.name || `solid_${i}`, tol)).join("\n");
      self.postMessage({ id, ok: true, text });
      return;
    }
    if (op === "step") {
      const b = builds.get(data.key || "model");
      if (!b || !b.solids.length) throw new Error("no build to export — build the model first");
      if (b.split) {
        // An exact import (importedSolid: an STL rebuilt on drop, a STEP file)
        // is written straight from the faces this build already made. Rebuilt
        // on the JS kernel it took minutes and kept a fraction of the faces:
        // a Benchy's 8,106 came out as 1,830 with 3,106 open edges, which a
        // slicer shows as half a boat. See src/facetstep.js.
        let hist = null;
        try { hist = typeof b.json === "string" ? JSON.parse(b.json) : b.json; } catch { /* fine */ }
        const exactImport = (hist?.features || []).some((f) => f?.type === "IMPORT3D" && typeof f.inputParams?.stepText === "string");
        if (exactImport && b.split.solids?.length) {
          const r = trianglesStep(b.split.solids, data.name || "model");
          trace(`STEP from the build's own faces: ${r.faces} faces, ${r.openEdges} open edges`);
          self.postMessage({ id, ok: true, text: r.step, faces: r.faces, openEdges: r.openEdges, source: "build" });
          return;
        }
        // The Rust kernel can write exact STEP, but only from full solid JSON,
        // and a history build hands back handles (see BREPcodeRustKernel's
        // recommendations). Until it can, STEP comes from the JS kernel, built
        // once on demand from the same history; if that rebuild fails, from
        // this build's own faces instead.
        if (!b.ph) {
          const ph = new (await getPartHistory())();
          await ph.fromJSON(b.json);
          if ((ph.features || []).some((f) => f?.type === "IMPORT3D")) await ensureImportClonePatch();
          try { await ph.runHistory({ throwOnFeatureError: true }); }
          catch (e) {
            if (!b.split.solids?.length) throw e;
            trace(`JS rebuild for STEP failed (${e?.message || e}); writing the build's own faces`);
            const r = trianglesStep(b.split.solids, data.name || "model");
            self.postMessage({ id, ok: true, text: r.step, faces: r.faces, openEdges: r.openEdges, source: "build" });
            return;
          }
          b.ph = ph;
          b.jsSolids = (ph.scene?.children || []).filter((o) => o && o.type === "SOLID" && typeof o.toSTL === "function");
        }
      }
      const stepSolids = b.split ? b.jsSolids : b.solids;
      const generateSTEP = await loadGenerateSTEP();
      const res = generateSTEP(stepSolids, {
        name: data.name || "model", precision: 6, applyWorldTransform: true,
      });
      if (!res?.data) throw new Error("STEP exporter returned no data.");
      self.postMessage({ id, ok: true, text: res.data });
      return;
    }
    // "stl2step" (Open as an exact solid) moved out of this worker on
    // 2026-11-01: viewer/stl2step-worker.js, one throwaway worker per attempt,
    // because the reconstruction can trap or hang on some meshes and this
    // worker's kernel instance builds every model (src/stlexact.js).
    // a helper's one job: a part, on SMLib (its reply is copied, not
    // transferred: the engine's buffers may still be views it keeps)
    if (op === "smlibModule") {
      if (!smlibModule && data.module) smlibModule = data.module;
      loadSmlib().catch(() => { /* recorded in smlibFailure */ });
      return;
    }
    // the same for the Rust kernel, when the parts pool builds on it
    if (op === "rustModule") {
      if (!rustWasmModule && data.module) rustWasmModule = data.module;
      if (data.early) {                  // the page's own download: in, or failed (null)
        earlyRustGot?.(data.module || null);
        if (!data.module && !rustKernel) return;   // nothing was waiting for it
      }
      loadRust(data.rustWasmUrl).catch(() => { /* recorded in rustFailure */ });
      return;
    }
    // STEP -> code (viewer/stepcode.js): every candidate part the page
    // compiled (placed as its first copy) is built on the Rust kernel and
    // compared with the kernel's own import of the file, then each other copy
    // is found where its placement puts it; a copy with no exact match comes
    // back as its own STEP, to be kept as an importedSolid
    // (src/step2code-verify.js). A body with no exact match may come back
    // with a close one: the candidate (an exact try that missed, or one the
    // page marked close) covering most of it, its missing and extra volume,
    // and where they are (close.points), for the page to offer.
    if (op === "step2code") {
      const rust = await loadRust(data.rustWasmUrl);
      dropStepBodies(rust);
      const kernel = kernelBodies(rust, data.step);
      let sliced = false;
      const out = [];
      const keepOf = (box, name) => {
        const k = nearestByBox(kernel, box);
        let step = null, mesh = null, err = null;
        if (k) {
          try { step = solidStep(rust, k.handle, name || "body"); k.used = true; } catch (e) { err = `its STEP could not be written: ${String(e?.message || e).slice(0, 80)}`; }
          if (step) { try { mesh = solidStl(rust, k.handle, name || "body"); } catch { /* the STEP alone */ } }
        }
        return { step, mesh, err };
      };
      try {
        for (const b of data.bodies) {
          const why = [...(b.why || [])];
          let done = null, cand = null, best = null;
          const near = (i, x, kr = rust) => {
            const k = nearestByBox(kernel, b.box);
            let cov = null;
            try { cov = k?.json ? coverage(rust, fileSide(k), x, boxUnion(k.box, b.box), false, kr) : null; } catch (e) { trapped(e); }
            if (cov && cov.match >= CLOSE_MIN && (!best || cov.match > best.cov.match)) best = { i, cov, x, k, kr };
          };
          const order = [...b.candidates.keys()].sort((i, j) => (b.candidates[i].close ? 1 : 0) - (b.candidates[j].close ? 1 : 0));
          for (const i of order) {
            const c = b.candidates[i];
            if (done || (c.close && best?.cov.match === 1)) break;
            if (!c.json) { if (!c.close) why.push(`${c.kind}: ${c.error || "did not compile"}`); continue; }
            let h, made = false, x = null;
            try {
              // a close candidate: its layers each on their own (a group,
              // never unioned), on the throwaway kernel
              const kr = c.close ? await isoKernel(data.rustWasmUrl) : rust;
              const r = await runEngine(c.json, { rust: kr, manifold: loadManifold });
              if (r.lane !== "exact" || !r.solids.length || r.solids.some((x) => x.handle == null)) throw new Error(`not exact (${r.lane})`);
              if (c.close) x = { parts: r.solids.map((s) => measure(kr, s.handle)) };
              else { h = unionAll(rust, r.solids.map((x) => x.handle)); made = r.solids.length > 1; }
            } catch (e) { if (c.close) trapped(e); else why.push(`${c.kind}: did not build (${String(e?.message || e).slice(0, 120)})`); continue; }
            let m = null;
            try { if (!c.close) { x = measure(rust, h); m = bestMatch(rust, kernel, x, b.box); } }
            catch (e) { why.push(`${c.kind}: the check failed (${String(e?.message || e).slice(0, 100)})`); continue; }
            finally { if (made) { try { rust.free_solid(h); } catch { /* gone */ } } }
            if (!c.close) cand = x;
            if (m && m.rel < SAME_SHAPE) { m.k.used = true; done = { ok: true, pick: i, diff: m.rel }; break; }
            if (!c.close) why.push(`${c.kind}: built, but it is not the same shape as the file (off by ${m ? (m.rel * 100).toPrecision(2) + "%" : "an unknown amount"})`);
            near(i, x, c.close ? isoRust : rust);
          }
          const copies = b.copies || [];
          if (done) {
            // the other copies: where their placement puts the part
            const found = placeInstances(kernel, cand, b.T, copies.map((x) => x.T), b.box);
            done.copies = copies.map((x, i) => (found[i] ? { ok: true } : { ok: false, ...keepOf(x.box, b.name), why: "this copy is not where the assembly's placement puts the part" }));
          } else {
            // nothing near enough (a freeform body): its own triangles,
            // sliced (src/step2code-mesh.js), for the page to compile and
            // send back to "step2codeSlices"
            let slices = null, prims = null, sliceDials = [];
            if (!(best?.cov.match > 0.995)) {
              const k = nearestByBox(kernel, b.box);
              try {
                if (k?.handle != null) {
                  const size = Math.hypot(k.box.hi[0] - k.box.lo[0], k.box.hi[1] - k.box.lo[1], k.box.hi[2] - k.box.lo[2]) || 1;
                  const m = rust.tessellate_handle(k.handle, Math.max(0.01, size * 3e-4));
                  const cylinders = (b.solid?.faces || []).filter((f) => f.surface?.type === "cylinder").map((f) => ({ o: f.surface.o, z: f.surface.z, r: f.surface.r }));
                  const ms = meshSliced({ P: m.take_positions(), I: m.take_indices() }, b.T, { cylinders });
                  slices = ms.pieces || null;
                  sliceDials = ms.dials || [];
                }
              } catch { /* no slices */ }
              // and as a few primitive blocks (src/step2code-prim.js)
              try { const pc = primCandidate(rust, k, b.T, b.solid || null); if (pc) prims = pc; } catch { /* no blocks */ }
            }
            const first = keepOf(b.box, b.name);
            if (first.err) why.push(first.err);
            done = { ok: false, step: first.step, mesh: first.mesh, why: summarize(why), copies: copies.map((x) => ({ ok: false, ...keepOf(x.box, b.name), why: summarize(why) })) };
            if (best) {
              // the one offered, measured again finer for its numbers and its map
              let cov = best.cov;
              try { cov = coverage(rust, fileSide(best.k), best.x, boxUnion(best.k.box, b.box), true, best.kr === isoRust || best.kr === rust ? best.kr : rust) || best.cov; } catch (e) { trapped(e); }
              done.close = { pick: best.i, match: cov.match, missing: cov.missing, extra: cov.extra, points: cov.points };
            }
            if (slices) { done.slices = slices; done.sliceDials = sliceDials; sliced = true; }
            if (prims) { done.prims = prims.pieces; done.primMethod = prims.method; sliced = true; }
          }
          out.push(done);
        }
      } finally {
        // slices to come back ("step2codeSlices"): the file's bodies stay, so
        // the file is not imported twice (seconds, on a freeform body)
        if (sliced) stepBodies = { text: data.step, kernel };
        else freeBodies(rust, kernel);
      }
      self.postMessage({ id, ok: true, bodies: out });
      return;
    }
    // the slices the page compiled (op "step2code" sent them as code): each
    // built on its own, the first way of it that builds kept, and the lot
    // measured against the file body, as one close candidate
    // (each slice built on the throwaway kernel: isoKernel)
    if (op === "step2codeSlices") {
      const rust = await loadRust(data.rustWasmUrl);
      let kernel;
      if (stepBodies?.text === data.step) { kernel = stepBodies.kernel; stepBodies = null; for (const k of kernel) k.used = false; }
      else { dropStepBodies(rust); kernel = kernelBodies(rust, data.step); }
      const out = [];
      // one body can come twice (its slices, then its blocks): the file's
      // body found for it the first time is the one measured against again
      const found = new Map();
      try {
        for (const b of data.bodies) {
          const keep = [], parts = [];
          // the plain slices in one build (b.plain: one group, the pieces it
          // holds); refused, the page sends every slice on its own instead
          if (b.plain) {
            let ok = false;
            try {
              const iso = await isoKernel(data.rustWasmUrl);
              const r = await runEngine(b.plain.json, { rust: iso, manifold: loadManifold });
              if (r.lane === "exact" && r.solids.length === b.plain.of.length && r.solids.every((x) => x.handle != null)) {
                parts.push(...r.solids.map((x) => measure(iso, x.handle)));
                ok = true;
              }
            } catch (e) { trapped(e); }
            if (!ok) { out.push({ plainRefused: true }); continue; }
          }
          const plainOf = new Set(b.plain?.of || []);
          b.pieces.forEach((_, k) => { if (plainOf.has(k)) keep[k] = 0; });
          for (const [n, ways] of b.pieces.entries()) {
            if (plainOf.has(n)) continue;
            let pick = -1;
            for (let w = 0; w < ways.length && pick < 0; w++) {
              if (!ways[w]) continue;
              try {
                const iso = await isoKernel(data.rustWasmUrl);
                const r = await runEngine(ways[w], { rust: iso, manifold: loadManifold });
                if (r.lane !== "exact" || !r.solids.length || r.solids.some((x) => x.handle == null)) continue;
                parts.push(...r.solids.map((x) => measure(iso, x.handle)));
                pick = w;
              } catch (e) { trapped(e); /* the next way */ }
            }
            keep[n] = pick;
          }
          const key = JSON.stringify(b.box);
          const k = found.get(key) ?? nearestByBox(kernel, b.box);
          if (k) found.set(key, k);
          let cov = null;
          try { cov = parts.length && k?.json && isoRust ? coverage(rust, fileSide(k), { parts }, boxUnion(k.box, b.box), true, isoRust) : null; } catch (e) { trapped(e); }
          if (k) k.used = true;
          out.push(cov ? { keep, match: cov.match, missing: cov.missing, extra: cov.extra, points: cov.points } : null);
        }
      } finally { freeBodies(rust, kernel); }
      self.postMessage({ id, ok: true, bodies: out });
      return;
    }
    if (op === "cancel") { cancelPool(); rustWaitCancel?.(); return; }
    if (op === "piece") {
      const out = data.kernel === "rust" ? await buildPieceRust(data.json, data) : await buildPieceSmlib(data.json, data);
      self.postMessage({ id, ok: true, out });
      return;
    }
    if (op === "ping") { self.postMessage({ id, ok: true }); return; }
    // from the page, no reply: the desktop's native kernel arriving or going
    if (op === "nativePort") { if (ports?.length) setNativePort([...ports]); return; }
    if (op === "nativeDown") { if (NATIVE_EXPECTED) dropNative(data.reason); return; }
    throw new Error(`unknown op "${op}"`);
  } catch (e) {
    self.postMessage({ id, ok: false, error: String(e?.message || e || "worker error").slice(0, 400) });
  }
};

trace("ready");
self.postMessage({ ready: true });

// The page's half of assemblies (src/assembly.js has the model's half).
//
// After a build, compile() has said which kernel features each copy of each
// part emitted. That is enough to give every mesh on screen an owner, and
// from there:
//
//   * the Parts card: what the model is made of, how many of each, colours;
//   * explode: each copy slides away from the middle (or along its own
//     `explode` vector), so a motor opens up like the drawing in a manual;
//   * Check fit: every pair of assembled copies intersected for real, the
//     overlaps painted red where they are and reported in mm³;
//   * Export parts: one STL per part, in its print pose and on the bed, a
//     parts.csv, and a true-curve STEP per part when the exact lane built it;
//   * Product shot: the assembled view re-lit on a white studio sweep, in
//     metal, copper or matte, with an optional cutaway wedge, as a PNG.
//
// The same functions answer the GUI buttons and the MCP tools, so what an
// assistant reports and what the person sees can't drift apart.

import * as THREE from "three";
import {
  instanceSoups, instanceLabel, checkFit, printPose, splitSTL, transformSoup, printMatrix, soupBounds, soupVolume, partsCSV, soupToBinarySTL, fileStem,
} from "../src/assembly.js";
import { applySurface, surfaceOf } from "./surface.js";

const FINISHES = {
  metal: { color: 0xb9bec6, metalness: 1, roughness: 0.32, tint: 0.35 },
  steel: { color: 0x9aa1ab, metalness: 1, roughness: 0.42, tint: 0.2 },
  aluminium: { color: 0xd4d8de, metalness: 1, roughness: 0.28, tint: 0.25 },
  copper: { color: 0xb8733a, metalness: 1, roughness: 0.3, tint: 0 },
  brass: { color: 0xc9a54a, metalness: 1, roughness: 0.3, tint: 0 },
  matte: { metalness: 0, roughness: 0.82, tint: 1 },
  gloss: { metalness: 0, roughness: 0.25, clearcoat: 0.6, tint: 1 },
  // what a machine is actually made of, beyond bare metal and printed plastic.
  // tint 1 keeps the part's own colour (anodising IS a colour).
  anodised: { metalness: 0.85, roughness: 0.5, tint: 1 },
  "black-oxide": { color: 0x23262b, metalness: 0.9, roughness: 0.55, tint: 0.1 },
  plastic: { metalness: 0, roughness: 0.55, tint: 1 },
  rubber: { metalness: 0, roughness: 0.97, tint: 1 },
  silicone: { metalness: 0, roughness: 0.9, tint: 1, sheen: 0.4 },
  // a tube or a cover you can see through: PTFE is milky, not clear
  ptfe: { metalness: 0, roughness: 0.45, tint: 1, transmission: 0.55, thickness: 2, ior: 1.35 },
  clear: { metalness: 0, roughness: 0.08, tint: 1, transmission: 0.92, thickness: 2, ior: 1.5 },
  pcb: { metalness: 0.1, roughness: 0.6, tint: 1, clearcoat: 0.3 },
  // the finishes a product shot is judged by
  chrome: { color: 0xf6f8fa, metalness: 1, roughness: 0.015, tint: 0.05, env: 1.45 }, // a mirror: what it shows IS the studio round it
  nickel: { color: 0xbdb2a0, metalness: 1, roughness: 0.3, tint: 0.08, env: 1.1 },     // nickel plating (magnets, fasteners): warmer and softer than chrome, so the two read apart
  brushed: { color: 0xc3c7cc, metalness: 1, roughness: 0.34, tint: 0.15, anisotropy: 0.85 }, // brushed stainless (streaked where the mesh has UVs)
  "powder-coat": { metalness: 0.05, roughness: 0.5, tint: 1, clearcoat: 0.25, clearcoatRoughness: 0.45 }, // a coloured machine body
  enamel: { metalness: 0, roughness: 0.18, tint: 1, clearcoat: 1, clearcoatRoughness: 0.05 },  // glossy painted or glazed
  // a 3D print: the part's own colour, its layer lines drawn across its print pose (0.2 mm, rounded beads)
  printed: { metalness: 0, roughness: 0.48, tint: 1, sheen: 0.25, layers: 0.2 },
  pla: { metalness: 0, roughness: 0.42, tint: 1, sheen: 0.25, layers: 0.2 },
  petg: { metalness: 0, roughness: 0.25, tint: 1, clearcoat: 0.35, layers: 0.2 },
  // TPU: a printed rubber. Matte, with the soft bloom a rubbery surface has at grazing angles (sheen), a touch of
  // depth in the colour, and its layer lines softer than a rigid print's
  tpu: { metalness: 0, roughness: 0.86, tint: 1, sheen: 0.45, sheenRoughness: 0.5, sheenTint: 0.35, layers: 0.2, layerDepth: 0.12 },
  glass: { metalness: 0, roughness: 0.02, tint: 1, transmission: 0.97, thickness: 3, ior: 1.52 },
  wood: { metalness: 0, roughness: 0.48, tint: 1, clearcoat: 0.3, clearcoatRoughness: 0.35, sheen: 0.25, sheenTint: 0.5 },   // oiled hardwood: a handle, a knob
  // a lit indicator: its colour glows (a lamp under a switch that is on, an LED); give an unlit one gloss in a dark colour
  lamp: { metalness: 0, roughness: 0.2, tint: 1, clearcoat: 0.6, emissive: 2.2 },
  // food and the table it sits on (Blender Cycles gives these subsurface light, browning and relief: FOOD in
  // scripts/blender-render.py); here, the nearest plain look
  roast: { metalness: 0, roughness: 0.35, tint: 1, clearcoat: 0.55, clearcoatRoughness: 0.2, sheen: 0.2, sheenTint: 0.6 },
  pastry: { metalness: 0, roughness: 0.65, tint: 1, sheen: 0.2, sheenTint: 0.6 },
  custard: { metalness: 0, roughness: 0.35, tint: 1, clearcoat: 0.25, clearcoatRoughness: 0.3 },
  mash: { metalness: 0, roughness: 0.5, tint: 1, sheen: 0.3, sheenTint: 0.8 },
  cream: { metalness: 0, roughness: 0.45, tint: 1, sheen: 0.3, sheenTint: 0.9 },
  butter: { metalness: 0, roughness: 0.18, tint: 1, clearcoat: 0.4 },
  gravy: { metalness: 0, roughness: 0.08, tint: 1, clearcoat: 0.6, clearcoatRoughness: 0.04 },
  veg: { metalness: 0, roughness: 0.26, tint: 1, clearcoat: 0.45, clearcoatRoughness: 0.12 },
  herb: { metalness: 0, roughness: 0.45, tint: 1, sheen: 0.3 },
  berry: { metalness: 0, roughness: 0.08, tint: 1, clearcoat: 0.8 },
  jelly: { metalness: 0, roughness: 0.06, tint: 1, clearcoat: 0.6, transmission: 0.3, thickness: 6, ior: 1.36 },
  papery: { metalness: 0, roughness: 0.55, tint: 1, sheen: 0.4 },
  rind: { metalness: 0, roughness: 0.3, tint: 1, clearcoat: 0.4, clearcoatRoughness: 0.2 },
  nut: { metalness: 0, roughness: 0.5, tint: 1 },
  ceramic: { metalness: 0, roughness: 0.08, tint: 1, clearcoat: 1, clearcoatRoughness: 0.03 },
  linen: { metalness: 0, roughness: 0.9, tint: 1, sheen: 0.7, sheenRoughness: 0.6, sheenTint: 0.4 },
  wine: { metalness: 0, roughness: 0.02, tint: 1, transmission: 0.9, thickness: 20, ior: 1.34 },
  oak: { metalness: 0, roughness: 0.45, tint: 1, clearcoat: 0.35, clearcoatRoughness: 0.25, sheen: 0.2, sheenTint: 0.5 },
  grape: { metalness: 0, roughness: 0.38, tint: 1, sheen: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35 },
};

// Layer lines, drawn not modelled: the surface normal is bent across each 0.2 mm
// bead in the direction the part prints (its print pose), so a printed part reads
// as printed without a single extra triangle. They fade out where a layer is
// smaller than a pixel instead of shimmering.
function withLayerLines(mat, turn, layer, depth = 0.22) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTurn = { value: turn };
    sh.uniforms.uLayer = { value: layer };
    sh.uniforms.uDepth = { value: depth };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nuniform mat4 uTurn;\nvarying float vLayerZ;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvLayerZ = (uTurn * modelMatrix * vec4(transformed, 1.0)).z;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uLayer;\nuniform float uDepth;\nvarying float vLayerZ;")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        float t = vLayerZ / uLayer;
        float fade = clamp(1.6 - fwidth(t) * 3.0, 0.0, 1.0);
        float x = fract(t) * 2.0 - 1.0;
        float h = uLayer * uDepth * sqrt(max(1.0 - x * x, 0.0)) * fade;
        vec3 sp = -vViewPosition;
        vec3 sx = dFdx(sp), sy = dFdy(sp);
        float dhx = dFdx(h), dhy = dFdy(h);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
        normal = normalize(abs(det) * normal - grad);
      }`);
  };
  mat.customProgramCacheKey = () => "brepcode-layers";
  return mat;
}

// The studio the reflections come from: a dim room with big soft light boxes (a
// key above, strips each side, a low fill), the way products are lit. Chrome and
// polished metal ARE their reflections: in an empty room they render grey.
export function softboxStudio() {
  const s = new THREE.Scene();
  // a photo studio's cyclorama: dark above, a bright floor below and a hard white horizon
  // between them, which is what makes chrome look like chrome (a clean light-dark edge
  // running round every curve) instead of a grey smear
  const room = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 24), new THREE.MeshBasicMaterial({ color: 0x3c4047, side: THREE.BackSide }));
  s.add(room);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.31, 0.33) }));
  floor.position.z = -6; s.add(floor);
  const band = (h, z, k) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(29, 29, h, 64, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.BackSide }));
    m.rotation.x = Math.PI / 2; m.position.z = z; s.add(m);
  };
  band(4, -1.5, 2.8);   // the horizon: a white line round every curve...
  band(3, -5, 0.04);    // ...with a black one under it: the hard light-dark edge chrome is recognised by
  band(1.5, 7, 1.4);    // a thin rim band higher up, for faces that look up and out
  band(2, -12, 1.1);    // a soft floor bounce, so a mirror seen from above is not one flat grey
  const box = (w, h, at, look, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k * 1.02), side: THREE.DoubleSide }));
    m.position.set(...at); m.lookAt(...look); s.add(m);
  };
  box(26, 26, [0, -2, 19], [0, 0, 0], 6.5);        // key, overhead (big: top faces of chrome reflect it)
  box(4, 22, [-17, -6, 4], [0, 0, 0], 6);          // strip, left
  box(4, 22, [17, -4, 6], [0, 0, 0], 4.5);         // strip, right
  box(22, 5, [0, -18, -6], [0, 0, 0], 1.6);        // low fill, front
  box(10, 10, [6, 17, 10], [0, 0, 0], 2.5);        // kicker, behind
  return s;
}
const BACKDROPS = {
  white: null,
  studio: ["#f7f8fa", "#d9dde3"],      // soft grey sweep, light in the middle
  dark: ["#3b4048", "#14161a"],        // charcoal, for metal and chrome
  blue: ["#e9eff7", "#b9c7da"],
};
export const FINISH_NAMES = Object.keys(FINISHES);
export const FINISH_TABLE = FINISHES;   // the window shows the same finishes the render does
export const RENDER_PRESETS = ["studio", "metal", "copper", "matte"];

export function createAssemblyView(ctx) {
  const { scene, modelGroup } = ctx;
  let instances = [];        // partHistory.assembly: { name, index, count, world, ids, spec }
  let parts = [];            // one row per named part
  let owner = new Map();     // feature id -> instance index
  let centres = [];          // each copy's assembled centre
  let mid = new THREE.Vector3();
  let explodeT = 0;
  let soupCache = null;      // instance soups for THIS build
  let lastFit = null;
  const hidden = new Set();  // part names switched off in the Parts card (kept across rebuilds)
  const clashGroup = new THREE.Group();
  clashGroup.name = "fit-clashes";
  scene.add(clashGroup);

  const active = () => instances.length > 0;

  // ---- after every build -------------------------------------------------
  function update(asm) {
    instances = Array.isArray(asm) ? asm : [];
    soupCache = null;
    lastFit = null;
    clearClashes();
    parts = [];
    owner = new Map();
    const byName = new Map();
    instances.forEach((inst, k) => {
      for (const id of inst.ids) owner.set(id, k);
      if (!byName.has(inst.name)) {
        const row = { name: inst.name, count: inst.count, color: inst.spec?.color ?? null,
          finish: inst.spec?.finish ?? null, print: inst.spec?.print ?? "asis", first: k,
          buy: inst.spec?.buy ?? null, material: inst.spec?.material ?? null, note: inst.spec?.note ?? null, kit: inst.spec?.kit ?? null, group: inst.spec?.group ?? null, tags: inst.spec?.tags ?? [] };
        byName.set(inst.name, row);
        parts.push(row);
      }
    });
    for (const n of [...hidden]) if (!byName.has(n)) hidden.delete(n);
    attach();
    ctx.onChange?.();
  }

  // Give every mesh its copy, measure where each copy sits, and put the
  // explode back where the slider has it.
  function attach() {
    const boxes = instances.map(() => new THREE.Box3());
    const all = new THREE.Box3();
    for (const m of modelGroup.children) {
      if (!m.isMesh) continue;
      const k = owner.get(m.userData.featureId);
      m.userData.asm = k;
      if (k === undefined || !m.geometry) continue;
      m.position.set(0, 0, 0);
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      boxes[k].union(m.geometry.boundingBox);
      all.union(m.geometry.boundingBox);
    }
    centres = boxes.map((b) => (b.isEmpty() ? null : b.getCenter(new THREE.Vector3())));
    mid = all.isEmpty() ? new THREE.Vector3() : all.getCenter(new THREE.Vector3());
    applyDecals();
    applyExplode();
  }

  // ---- decals: a part's picture, printed across its front (-Y face), stretched over its X width and Z height
  const decalTex = new Map();
  function decalTexture(src) {
    let t = decalTex.get(src);
    if (!t) {
      const url = /^(data:|https?:|blob:|app:|file:)/.test(src) || src.startsWith("/") ? src : `decals/${src.replace(/^\.?\/?(decals\/)?/, "")}`;
      t = new THREE.TextureLoader().load(url, () => ctx.onChange?.(), undefined, () => console.warn("decal: cannot load", url));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      decalTex.set(src, t);
    }
    return t;
  }
  function decalMaterial(mesh, src) {
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox, pos = g.attributes.position;
    const w = Math.max(b.max.x - b.min.x, 1e-6), h = Math.max(b.max.z - b.min.z, 1e-6);
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) { uv[2 * i] = (pos.getX(i) - b.min.x) / w; uv[2 * i + 1] = (pos.getZ(i) - b.min.z) / h; }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.MeshStandardMaterial({ map: decalTexture(src), roughness: 0.6, metalness: 0 });
    mat.userData.decal = src;
    return mat;
  }
  function applyDecals() {
    for (const m of modelGroup.children) {
      const src = m.isMesh && m.geometry ? partOf(m)?.spec?.decal : null;
      if (!src || m.material?.userData?.decal === src) continue;
      m.material = decalMaterial(m, src);
    }
  }

  function explodeOffset(k, t) {
    const inst = instances[k], c = centres[k];
    if (!c) return new THREE.Vector3();
    const own = inst.spec?.explode;
    if (Array.isArray(own)) {
      // a part's own direction, turned with the copy (so twelve pods each
      // slide out along their own spoke)
      const rot = new THREE.Matrix4().extractRotation(new THREE.Matrix4().fromArray(inst.world));
      return new THREE.Vector3(...own).applyMatrix4(rot).multiplyScalar(t);
    }
    return c.clone().sub(mid).multiplyScalar(t * 1.2);
  }

  function applyExplode() {
    for (const m of modelGroup.children) {
      const k = m.userData?.asm;
      if (k === undefined) continue;
      // explode slides the part from wherever the motion has it (viewer/motionplay.js)
      m.userData.explodeOffset = explodeOffset(k, explodeT);
      if (ctx.place) ctx.place(m, m.userData.explodeOffset); else m.position.copy(m.userData.explodeOffset);
      m.visible = !hidden.has(instances[k]?.name);
    }
    modelGroup.updateMatrixWorld(true);
    clashGroup.visible = explodeT === 0;
  }

  function setExplode(t) {
    explodeT = Math.max(0, Math.min(1, Number(t) || 0));
    applyExplode();
    ctx.onExplode?.(explodeT);
    return explodeT;
  }

  // Switch every copy of a named part on or off. Hidden parts drop out of the
  // view, picking and product shots; fit check and export still use them all.
  function setHidden(name, off) {
    if (off) hidden.add(name); else hidden.delete(name);
    applyExplode();
    ctx.onVisibility?.();
    ctx.onChange?.();
  }

  // ---- geometry ----------------------------------------------------------
  async function soups() {
    if (soupCache) return soupCache;
    const stl = await ctx.exportSTL();
    if (!stl) throw new Error("the kernel returned no mesh");
    soupCache = instanceSoups(instances, stl);
    return soupCache;
  }

  function need() {
    if (!active()) throw new Error("the model on screen is not an assembly — return assembly({ name: { shape, … }, … }) to get named parts");
  }

  // ---- fit check ---------------------------------------------------------
  function clearClashes() {
    for (const c of [...clashGroup.children]) { c.geometry?.dispose(); clashGroup.remove(c); }
  }
  const clashMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.85, depthTest: false });
  const clashEdge = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false });

  async function fit({ minVolume = 0.01, paint = true } = {}) {
    need();
    ctx.beforeCheck?.();
    const list = await soups();
    const { loadManifold, weld } = await import("../src/fizzcore.js");
    const wasm = await loadManifold();
    const items = instances.map((inst, k) => ({ label: instanceLabel(inst), soup: list[k] }));
    const r = await checkFit(wasm, weld, items, {
      minVolume,
      onProgress: (n, of) => ctx.setStatus?.("busy", `Checking fit… ${n} of ${of} pairs`),
    });
    clearClashes();
    if (paint) {
      if (explodeT) setExplode(0);
      for (const c of r.clashes) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(c.soup, 3));
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, clashMat);
        mesh.renderOrder = 999;
        clashGroup.add(mesh);
        const box = new THREE.Box3Helper(new THREE.Box3().setFromBufferAttribute(g.attributes.position).expandByScalar(0.6), 0xff4d4d);
        box.material = clashEdge;
        box.renderOrder = 1000;
        clashGroup.add(box);
      }
    }
    lastFit = {
      ok: true, clear: r.clashes.length === 0, parts: r.parts, pairsChecked: r.pairsChecked, pairsTotal: r.pairsTotal,
      note: "pairsChecked counts the pairs whose boxes overlap: only those can touch, so the rest are clear without being intersected",
      // clear means nothing OVERLAPS. A part that hangs in the air passes that
      // test perfectly, so say which parts come near nothing at all.
      floating: r.floating,
      // the air between parts that come within 1 mm: closest approach, and the usual
      // distance between the walls that face each other (tightest first)
      gaps: r.gaps.slice(0, 40), gapsTotal: r.gaps.length,
      clashes: r.clashes.map(({ soup, ...c }) => c),
      notClosed: r.notClosed,
      totalOverlap: +r.clashes.reduce((n, c) => n + c.volume, 0).toFixed(3),
    };
    ctx.onChange?.();
    return lastFit;
  }

  // One of each part somebody prints, the way up it prints, solid by solid
  // (src/printcheck.js reads them; bought parts are not printed).
  async function printItems() {
    need();
    const byName = splitSTL(await ctx.exportSTL() || "");
    return parts.filter((p) => !p.buy).map((p) => {
      const inst = instances[p.first], own = new Set(inst.ids);
      const soups = [...byName].filter(([n]) => own.has(n)).map(([, s]) => s);
      const whole = new Float32Array(soups.reduce((n, s) => n + s.length, 0));
      let o = 0; for (const s of soups) { whole.set(s, o); o += s.length; }
      const m = whole.length ? printPose(whole, inst.world, p.print).matrix : null;
      return { label: p.name, count: p.count, soups: m ? soups.map((s) => transformSoup(s, m)) : [] };
    }).filter((it) => it.soups.length);
  }

  // ---- export parts ------------------------------------------------------
  // One file per PART (not per copy): the copy that comes first, taken back
  // into the part's own frame, turned by its print setting and stood on the
  // bed. STEP is only offered when the exact lane built the model, because
  // that is what makes a true-curve STEP the same part as the STL.
  // drawings: true adds a drawing sheet per part (<part>-drawing.svg, the part
  // alone in its print pose) and one of the whole thing with its exploded view
  // and parts list (assembly-drawing.svg). A bought part gets no STL.
  // drawings: "printed" draws only the parts somebody makes (a sheet for every
  // bought screw is 80 files nobody opens).
  async function exportParts({ step = "auto", drawings = false, drawingOpts = {}, onProgress = null } = {}) {
    const drawThis = (p) => drawings === true || drawings === "all" || (drawings === "printed" && !p.buy);
    need();
    const list = await soups();
    const exact = ctx.getEngine?.()?.engine === "exact";
    // auto: try each printed part. A model is on the mesh lane as soon as it
    // has one bowden tube in it, and the two printed brackets beside that tube
    // are still exact solids that deserve their STEP.
    const wantStep = step === true || step === "auto";
    const quiet = step === "auto" && !exact;
    let curved = null;
    const files = [], rows = [], skipped = [];
    for (const p of parts) {
      const inst = instances[p.first];
      const stem = fileStem(p.name);
      const posed = printPose(list[p.first], inst.world, p.print);
      const [mn, mx] = soupBounds(posed.soup);
      const row = { name: p.name, count: p.count, size: mn.map((v, k) => mx[k] - v), volume: soupVolume(posed.soup),
        print: p.buy ? "" : p.print, stl: p.buy ? "" : `${stem}.stl`, step: "", buy: p.buy, material: p.material, note: p.note, kit: p.kit, group: p.group, tags: p.tags || [], drawing: "" };
      if (!p.buy) files.push({ name: row.stl, bytes: soupToBinarySTL(posed.soup, `BREPcode part ${p.name}`) });
      if (drawThis(p) && inst.spec?.shape) {
        onProgress?.(`drawing of ${p.name}`);
        try {
          if (!curved) { curved = await ctx.getCurved(); await curved.loadReplicad(); }
          const local = new THREE.Matrix4().copy(posed.matrix).multiply(new THREE.Matrix4().fromArray(inst.world));
          const tris = Array.from(posed.soup);
          const svg = await curved.curvedDrawingSVG({ __brepscript: true, kind: "group", children: [{ __brepscript: true, kind: "xform", matrix: local, child: inst.spec.shape,
            asmPart: { name: p.name, index: 0, count: 1 } }] },
            { ...drawingOpts, title: p.name, material: p.material || drawingOpts.material, size: row.size, exploded: false, meshOf: async () => tris });
          row.drawing = `${stem}-drawing.svg`;
          files.push({ name: row.drawing, bytes: new TextEncoder().encode(svg) });
        } catch (e) { skipped.push(`${p.name}-drawing.svg: ${String(e?.message || e).slice(0, 160)}`); }
      }
      if (wantStep && inst.spec?.shape && !p.buy) {
        onProgress?.(`STEP for ${p.name}`);
        try {
          if (!curved) { curved = await ctx.getCurved(); await curved.loadReplicad(); }
          const local = new THREE.Matrix4().copy(posed.matrix).multiply(new THREE.Matrix4().fromArray(inst.world));
          // asmPart marks it as an assembly part, so edges picked by direction
          // keep meaning the part's own axes (curved.js edgePick)
          const blob = await curved.curvedStepBlob({ __brepscript: true, kind: "xform", matrix: local, child: inst.spec.shape,
            asmPart: { name: p.name, index: 0, count: 1 } });
          row.step = `${stem}.step`;
          files.push({ name: row.step, bytes: new Uint8Array(await blob.arrayBuffer()) });
        } catch (e) { if (!quiet || !/unknown node kind|no analytic equivalent/.test(String(e?.message))) skipped.push(`${p.name}.step: ${String(e?.message || e).slice(0, 160)}`); }
      }
      rows.push(row);
    }
    if (drawings && ctx.getRoot?.()) {
      onProgress?.("drawing of the assembly");
      try {
        if (!curved) { curved = await ctx.getCurved(); await curved.loadReplicad(); }
        const svg = await curved.curvedDrawingSVG(ctx.getRoot(), { ...drawingOpts, title: drawingOpts.title || "assembly",
          meshOf: async (node, i) => (list[i] ? Array.from(list[i]) : null) });
        files.push({ name: "assembly-drawing.svg", bytes: new TextEncoder().encode(svg) });
      } catch (e) { skipped.push(`assembly-drawing.svg: ${String(e?.message || e).slice(0, 160)}`); }
      // the other pages of the set: the exploded sheet, and one for each kit
      const meshOf = async (node, i) => (list[i] ? Array.from(list[i]) : null);
      const pages = [{}, ...(curved.groupsOf ? curved.groupsOf(ctx.getRoot()) : []).map((group) => ({ group })), ...(curved.kitsOf ? curved.kitsOf(ctx.getRoot()) : []).map((kit) => ({ kit }))];
      for (const { kit = null, group = null } of pages) {
        const name = kit ? `kit-${fileStem(kit)}-exploded.svg` : group ? `group-${fileStem(group)}-exploded.svg` : "assembly-exploded.svg";
        onProgress?.(kit || group ? `exploded view of ${kit || group}` : "exploded view");
        try {
          const svg = curved.explodedSheetSVG ? await curved.explodedSheetSVG(ctx.getRoot(), { ...drawingOpts, title: drawingOpts.title || "assembly", meshOf, kit, group }) : null;
          if (svg) files.push({ name, bytes: new TextEncoder().encode(svg) });
        } catch (e) { skipped.push(`${name}: ${String(e?.message || e).slice(0, 160)}`); }
      }
    }
    const csv = partsCSV(rows);
    files.push({ name: "parts.csv", bytes: new TextEncoder().encode(csv) });
    return {
      files, csv, skipped, step: wantStep,
      parts: rows.map((r) => ({ ...r, size: r.size.map((v) => +v.toFixed(2)), volume: +r.volume.toFixed(1) })),
    };
  }

  // The drawing of ONE part alone, in its print pose: what export_parts
  // writes as <part>-drawing.svg, for looking at before exporting.
  // The exploded sheet of the whole model, or of one kit.
  async function explodedDrawing(kit, drawingOpts = {}) {
    need();
    const list = await soups();
    const curved = await ctx.getCurved(); await curved.loadReplicad();
    const kits = curved.kitsOf(ctx.getRoot()), groups = curved.groupsOf(ctx.getRoot());
    // the name of a kit or of a group: a group's page shows its kits whole
    const group = kit && !kits.includes(kit) && groups.includes(kit) ? kit : null;
    if (group) kit = null;
    if (kit && !kits.includes(kit)) throw new Error(`no kit or group named "${kit}": ${kits.length ? `the kits are ${kits.join(", ")}` : "no part has a kit: name"}${groups.length ? `; the groups are ${groups.join(", ")}` : ""}`);
    const svg = await curved.explodedSheetSVG(ctx.getRoot(), { ...drawingOpts, kit: kit || null, group, meshOf: async (node, i) => (list[i] ? Array.from(list[i]) : null) });
    if (!svg) throw new Error(kit || group ? `${kit || group} is one part: there is nothing to take apart` : "the model is one part: there is nothing to take apart");
    return svg;
  }

  async function partDrawing(name, drawingOpts = {}) {
    need();
    const p = parts.find((q) => q.name === name);
    if (!p) throw new Error(`no part named "${name}": the parts are ${parts.map((q) => q.name).join(", ")}`);
    const list = await soups();
    const inst = instances[p.first];
    if (!inst.spec?.shape) throw new Error(`${name} has no shape of its own to draw`);
    const posed = printPose(list[p.first], inst.world, p.print);
    const [mn, mx] = soupBounds(posed.soup);
    const curved = await ctx.getCurved(); await curved.loadReplicad();
    const local = new THREE.Matrix4().copy(posed.matrix).multiply(new THREE.Matrix4().fromArray(inst.world));
    const tris = Array.from(posed.soup);
    return curved.curvedDrawingSVG({ __brepscript: true, kind: "group", children: [{ __brepscript: true, kind: "xform", matrix: local, child: inst.spec.shape,
      asmPart: { name: p.name, index: 0, count: 1 } }] },
      { ...drawingOpts, title: p.name, material: p.material || drawingOpts.material, size: mn.map((v, k) => mx[k] - v), exploded: false, meshOf: async () => tris });
  }

  // ---- product shot ------------------------------------------------------
  function partOf(mesh) { const k = mesh.userData?.asm; return k === undefined ? null : instances[k]; }

  function shotMaterial(mesh, preset, planes, layers = true) {
    const src = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const inst = partOf(mesh);
    // the colour the code gave the part: the on-screen mesh can be repainted by a
    // Material-panel preset of the same name as its finish ("petg", "pla")
    let base = src?.color ? src.color.clone() : new THREE.Color(0x9fb4d6);
    try { if (inst?.spec?.color != null) base = new THREE.Color(inst.spec.color); } catch { /* a colour three cannot read: keep the mesh's */ }
    const want = preset === "studio" ? (inst?.spec?.finish || "matte") : preset;
    const f = FINISHES[want] || FINISHES.matte;
    const color = f.color != null ? new THREE.Color(f.color).lerp(base, f.tint ?? 0) : base;
    if (inst?.spec?.decal && mesh.geometry?.attributes?.uv) {
      const dm = new THREE.MeshPhysicalMaterial({ map: decalTexture(inst.spec.decal), roughness: 0.6, clippingPlanes: planes, clipIntersection: true });
      dm.userData.decal = inst.spec.decal;
      return dm;
    }
    const mat = new THREE.MeshPhysicalMaterial({
      color, metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat || 0, clearcoatRoughness: f.clearcoatRoughness ?? 0.1,
      sheen: f.sheen || 0, sheenColor: f.sheenTint != null ? color.clone().lerp(new THREE.Color(0xffffff), f.sheenTint) : new THREE.Color(0xffffff), sheenRoughness: f.sheenRoughness ?? 0.6,
      transmission: f.transmission || 0, thickness: f.thickness || 0, ior: f.ior || 1.5,
      // brushed streaks need surface directions (UVs) a CAD mesh does not carry: without them they render black
      anisotropy: f.anisotropy && mesh.geometry?.attributes?.uv ? f.anisotropy : 0,
      envMapIntensity: f.env ?? 1,
      transparent: !!f.transmission,
      emissive: f.emissive ? color : new THREE.Color(0), emissiveIntensity: f.emissive || 0,
      clippingPlanes: planes, clipIntersection: true, side: THREE.FrontSide,
    });
    // the finish's texture (streaks, orange peel, grain), on millimetre UVs: viewer/surface.js
    try { applySurface(mat, want, mesh.geometry); } catch { /* no canvas (a worker): the plain finish */ }
    if (f.layers && layers) {
      // the print pose of this part: world -> the pose it prints in, so the lines run where the layers do
      let turn = new THREE.Matrix4();
      try {
        if (inst?.world) {
          const W = new THREE.Matrix4().fromArray(inst.world);
          turn = printMatrix(inst.spec?.print ?? "asis", W).multiply(W.clone().invert());
        }
      } catch { turn = new THREE.Matrix4(); }
      withLayerLines(mat, turn, f.layers, f.layerDepth ?? 0.22);
      // for the GLB: which way is up in the print pose (in world terms), so Blender draws the same lines
      const e = turn.elements;
      mat.userData.layerUp = [e[2], e[6], e[10]]; mat.userData.layerOff = e[14]; mat.userData.layerH = f.layers;
    }
    return mat;
  }

  // The meshes a focus names: part names, kit names, or a list of either.
  function meshesFor(focus) {
    if (focus == null || !active()) return null;
    const want = new Set((Array.isArray(focus) ? focus : [focus]).map(String));
    const out = [];
    for (const m of modelGroup.children) {
      const inst = partOf(m);
      if (!inst || !m.geometry) continue;
      if (want.has(inst.name) || (inst.spec?.kit && want.has(inst.spec.kit)) || (inst.spec?.group && want.has(inst.spec.group))) out.push(m);
    }
    if (!out.length) {
      const kits = [...new Set([...parts.map((q) => q.group), ...parts.map((q) => q.kit)].filter(Boolean))];
      throw new Error(`focus: no part or kit named ${[...want].join(", ")}; the parts are ${parts.map((q) => q.name).join(", ")}${kits.length ? `; the kits are ${kits.join(", ")}` : ""}`);
    }
    return out;
  }

  async function render({
    preset = "studio", cutaway = false, width = 1600, height = 1200, background = "#ffffff", view = null, explode = null,
    from = null, focus = null, zoom = 1, isolate = false, layers = true, backdrop = null, lens = null, hide = null, camera = null, glb = false,
    engine = "quick", samples = 256, onProgress = null, traceDebug = null,
    // film: many frames of one shot (viewer/clip.js): { meshes, boxes, count, spin, pose(i), draw(canvas, i) }
    film = null,
  } = {}) {
    if (!["quick", "real"].includes(engine)) throw new Error('engine is "quick" (seconds) or "real" (path-traced in the app); Blender Cycles is the MCP render cycles: true');
    if (engine === "real" && cutaway) throw new Error("cutaway is drawn by the quick engine only (the path tracer has no clipping): drop engine or cutaway");
    if (!modelGroup.children.length) throw new Error("nothing on screen to render — build a model first");
    if (!RENDER_PRESETS.includes(preset)) throw new Error(`preset must be one of ${RENDER_PRESETS.join(", ")}`);
    width = Math.max(64, Math.min(4096, Math.round(width)));
    height = Math.max(64, Math.min(4096, Math.round(height)));
    const before = explodeT;
    if (explode != null && active()) setExplode(explode);
    // from: where the camera stands, as a direction from the model. A name or
    // [x, y, z]. (view is the window's own arrow buttons, which TURN from
    // wherever the camera is: fine for a person, useless for asking for "the
    // front three-quarter".)
    const NAMED = { front: [0, -1, 0], back: [0, 1, 0], right: [1, 0, 0], left: [-1, 0, 0], top: [0, 0, 1], bottom: [0, 0, -1],
      iso: [1, -1.25, 0.8], "iso-left": [-1, -1.25, 0.8], "iso-back": [-1, 1.25, 0.8], "iso-back-right": [1, 1.25, 0.8], low: [1, -1.25, 0.15] };
    let fromDir = null;
    if (typeof from === "string" && NAMED[from]) fromDir = new THREE.Vector3(...NAMED[from]);
    else if (Array.isArray(from) && from.length === 3 && from.every((v) => Number.isFinite(+v))) fromDir = new THREE.Vector3(+from[0], +from[1], +from[2]);
    else if (from != null) throw new Error(`from is a direction [x, y, z] or one of ${Object.keys(NAMED).join(", ")}`);
    if (fromDir && fromDir.lengthSq() < 1e-9) throw new Error("from needs a direction that is not [0, 0, 0]");
    if (view && !fromDir) ctx.snapView?.(view);
    // The reflections are made by THIS renderer: a PMREM texture belongs to
    // the WebGL context that built it, and the main view's left every metal
    // in the shot reflecting nothing, which reads as black.
    const { RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js");
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    const pmrem = new THREE.PMREMGenerator(renderer);
    // the reflections: the softbox studio for the studio preset, the plain room for the others
    const room = preset === "studio" ? softboxStudio() : new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.03).texture;
    // backdrop: a sweep behind the model, composited after (the shot itself has a clear background)
    const sweep = backdrop && backdrop !== "white" ? (BACKDROPS[backdrop] || [backdrop, backdrop]) : null;
    if (backdrop && !(backdrop in BACKDROPS) && !/^#[0-9a-f]{3,8}$/i.test(String(backdrop))) throw new Error(`backdrop is one of ${Object.keys(BACKDROPS).join(", ")} or a colour like "#20242a"`);

    const shot = new THREE.Scene();
    shot.background = sweep ? null : new THREE.Color(background);
    shot.environment = env;
    const whole = new THREE.Box3();
    if (film) for (const b of film.boxes) whole.union(b); else whole.setFromObject(modelGroup);
    // focus: frame the shot on some of the parts (names, or kit names), the
    // rest still in the picture where the frame takes them in. A toolhead on
    // a 600 mm rail was 80 pixels wide in a shot of "the model".
    let box = whole;
    const subject = meshesFor(focus) || modelGroup.children.filter((m) => m.isMesh && m.visible && m.geometry);
    // Framed on each part's own box, not on the one box round all of them: a
    // machine seen from a corner fills far less of the picture than the box
    // it stands in, and the shot came out small with empty margins.
    const boxes = film ? film.boxes : subject.map((m) => new THREE.Box3().setFromObject(m)).filter((b) => !b.isEmpty());
    if (focus != null && active()) { box = new THREE.Box3(); for (const b of boxes) box.union(b); }
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const r = Math.max(size.length() / 2, 1);

    // The view's direction, but framed on the model: the window's own camera
    // is shifted to keep the model clear of open panels, and its aspect is
    // the window's, so copying it left the motor small in one corner.
    const cam = ctx.camera.clone();
    cam.aspect = width / height;
    if (lens != null) { const mm = Math.max(10, Math.min(1200, Number(lens) || 50)); cam.fov = 2 * Math.atan(12 / mm) * 180 / Math.PI; }
    const dir = fromDir ? fromDir.clone().normalize() : ctx.camera.getWorldDirection(new THREE.Vector3()).negate();
    if (fromDir) cam.up.set(0, Math.abs(dir.z) > 0.999 ? 1 : 0, Math.abs(dir.z) > 0.999 ? 0 : 1);
    let dist = r * 3;
    const corner = new THREE.Vector3();
    const camX = new THREE.Vector3(), camY = new THREE.Vector3(), camZ = new THREE.Vector3();
    const frameOn = boxes.length ? boxes : [box];
    for (let pass = 0; pass < 6; pass++) {
      cam.position.copy(c).addScaledVector(dir, dist);
      cam.lookAt(c);
      cam.near = Math.max(dist - r * 2, r / 100); cam.far = dist + r * 4;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const b of frameOn) for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam);
        x0 = Math.min(x0, corner.x); x1 = Math.max(x1, corner.x); y0 = Math.min(y0, corner.y); y1 = Math.max(y1, corner.y);
      }
      if (!(x1 > x0) || !(y1 > y0)) break;
      // centre the picture on what is drawn (the middle of the box is not the
      // middle of its picture in perspective), then close in
      const halfH = Math.tan((cam.fov * Math.PI / 180) / 2) * dist, halfW = halfH * cam.aspect;
      cam.matrixWorld.extractBasis(camX, camY, camZ);
      c.addScaledVector(camX, (x0 + x1) / 2 * halfW).addScaledVector(camY, (y0 + y1) / 2 * halfH);
      const ext = Math.max((x1 - x0) / 2, (y1 - y0) / 2);
      dist *= ext * 1.08;
    }
    dist /= Math.max(0.2, Math.min(8, Number(zoom) || 1));
    const rw = Math.max(whole.getSize(new THREE.Vector3()).length(), r);
    cam.position.copy(c).addScaledVector(dir, dist);
    cam.lookAt(c);
    cam.near = Math.max(dist - rw * 2, rw / 1000); cam.far = dist + rw * 4;
    cam.updateProjectionMatrix();

    // camera: an exact camera (scripts/camera-match.py solves one from a reference photo), so the render can be
    // laid over that photo: position, target, up, lens (35 mm equivalent) and shift (the photo's crop off the
    // lens centre, fractions of width and height). Framing, from and zoom are ignored.
    if (camera && camera.position && camera.target) {
      const v3 = (a) => new THREE.Vector3(Number(a[0]), Number(a[1]), Number(a[2]));
      cam.position.copy(v3(camera.position));
      cam.up.copy(camera.up ? v3(camera.up) : new THREE.Vector3(0, 0, 1));
      cam.lookAt(v3(camera.target));
      if (camera.lens) cam.fov = 2 * Math.atan(12 / Math.max(5, Number(camera.lens))) * 180 / Math.PI;
      const d = cam.position.distanceTo(v3(camera.target));
      cam.near = Math.max(1, d - rw * 2); cam.far = d + rw * 4;
      const sh = camera.shift || [0, 0];
      if (sh[0] || sh[1]) cam.setViewOffset(width, height, -Number(sh[0]) * width, -Number(sh[1]) * height, width, height);
      cam.updateProjectionMatrix();
      c.copy(v3(camera.target));
    }
    // the wedge faces the camera, so the cut is what you look into
    let planes = [];
    if (cutaway) {
      const d = new THREE.Vector3().subVectors(cam.position, c).setZ(0);
      if (d.lengthSq() < 1e-9) d.set(1, -1, 0);
      d.normalize();
      const turn = (deg) => d.clone().applyAxisAngle(new THREE.Vector3(0, 0, 1), deg * Math.PI / 180);
      planes = [turn(45), turn(-45)].map((a) => new THREE.Plane(a.clone().negate(), a.dot(c)));
    }

    const made = [];
    // inside faces: the part's own colour lightly tinted red, as in the live cut view
    const section = (m) => {
      const src = Array.isArray(m.material) ? m.material[0] : m.material;
      const base = src?.color ? src.color.clone() : new THREE.Color(0xc8ccd4);
      const mat = new THREE.MeshLambertMaterial({ color: base.lerp(new THREE.Color(0xff4a3d), 0.28), side: THREE.BackSide, clippingPlanes: planes, clipIntersection: true });
      made.push(mat);
      return mat;
    };
    // isolate: only the parts in focus are in the shot (a head seen from the
    // side is behind the other head; framing alone gave a picture of its back)
    const wanted = isolate && focus != null && active() ? new Set((Array.isArray(focus) ? focus : [focus]).map(String)) : null;
    const hidden = hide != null ? new Set((Array.isArray(hide) ? hide : [hide]).map(String)) : null;
    const follows = [];
    for (const m of film ? film.meshes : modelGroup.children) {
      if (!m.isMesh || !m.visible || !m.geometry) continue;
      if (hidden) { const inst = partOf(m); if (inst && (hidden.has(inst.name) || (inst.spec?.kit && hidden.has(inst.spec.kit)) || (inst.spec?.group && hidden.has(inst.spec.group)))) continue; }
      if (wanted) { const inst = partOf(m); if (!inst || !(wanted.has(inst.name) || (inst.spec?.kit && wanted.has(inst.spec.kit)) || (inst.spec?.group && wanted.has(inst.spec.group)))) continue; }
      const mat = shotMaterial(m, preset, planes, layers);
      made.push(mat);
      const inst0 = partOf(m);
      const add = (material) => {
        const s = new THREE.Mesh(m.geometry, material);
        s.name = inst0?.name || m.name || "part";
        s.userData = { part: inst0?.name || "", finish: inst0?.spec?.finish || "", color: inst0?.spec?.color || "", ...(inst0?.spec?.decal ? { decal: inst0.spec.decal } : {}) };
        s.matrixAutoUpdate = false;
        s.matrix.copy(m.matrixWorld);
        s.castShadow = true; s.receiveShadow = true;
        shot.add(s);
        if (film) follows.push([s, m]);
      };
      add(mat);
      if (cutaway) add(section(m));      // inside faces, seen only through the cut: reads as a solid section
    }

    // where the camera stood, in the form camera: takes back (and blender-render.py --camera reads)
    const shotCamera = { position: cam.position.toArray(), target: c.toArray(), up: cam.up.toArray(), lens: 12 / Math.tan((cam.fov * Math.PI / 180) / 2), width, height,
      ...(camera?.shift ? { shift: camera.shift } : {}) };
    let glbOut = null;
    if (glb) {
      const { GLTFExporter } = await import("three/addons/exporters/GLTFExporter.js");
      const grp = new THREE.Group();
      for (const o of shot.children) if (o.isMesh && o.material?.side !== THREE.BackSide) {
        // the shot's own material, as a plain PBR one any viewer reads (clear coat, glass, sheen and glow go as glTF
        // extensions; the finish's texture maps travel with it), with the finish and colour in its extras
        const src = o.material;
        const pm = new THREE.MeshPhysicalMaterial();
        for (const key of ["color", "metalness", "roughness", "clearcoat", "clearcoatRoughness", "sheen", "sheenColor", "sheenRoughness", "transmission", "thickness", "ior", "emissive", "emissiveIntensity", "normalMap", "normalScale", "roughnessMap", "map"]) {
          const v = src[key];
          if (v != null) pm[key] = v?.isColor || v?.isVector2 ? v.clone() : v;
        }
        pm.transparent = !!src.transmission;
        const sf = surfaceOf(o.userData.finish);
        const k = new THREE.Mesh(o.geometry, pm);
        k.name = o.name; k.userData = { ...o.userData, ...(sf ? { surface: sf.kind, surfacePeriod: sf.period, surfaceDepth: sf.depth } : {}),
          ...(src.userData?.layerUp ? { layerUp: src.userData.layerUp, layerOff: src.userData.layerOff, layerH: src.userData.layerH } : {}) };
        k.matrixAutoUpdate = false; k.matrix.copy(o.matrix);
        k.matrix.decompose(k.position, k.quaternion, k.scale);
        grp.add(k);
      }
      const buf = await new GLTFExporter().parseAsync(grp, { binary: true, onlyVisible: false });
      let bin = ""; const u8 = new Uint8Array(buf);
      for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      glbOut = { glb: btoa(bin) };
    }
    if (engine === "real") {
      // PATH-TRACED in the app, made to match the Blender render: the same studio (viewer/studio.json), the same
      // plain view, the shadow composited on the backdrop as Blender's shadow catcher does (viewer/studiotrace.js)
      const lib = await import("./vendor/pathtracer/pathtracer.js");
      const { traceShot } = await import("./studiotrace.js");
      // the backdrop behind, per pixel: white, or the sweep the quick render paints
      const bc = document.createElement("canvas"); bc.width = width; bc.height = height;
      const bg2 = bc.getContext("2d");
      if (sweep) {
        const grad = bg2.createRadialGradient(width * 0.5, height * 0.42, 0, width * 0.5, height * 0.5, Math.hypot(width, height) * 0.62);
        grad.addColorStop(0, sweep[0]); grad.addColorStop(1, sweep[1]);
        bg2.fillStyle = grad;
      } else bg2.fillStyle = background;
      bg2.fillRect(0, 0, width, height);
      const BD = bg2.getImageData(0, 0, width, height).data;
      try {
        const t = await traceShot({ lib, renderer, shot, cam, width, height, samples, box: wanted ? box : whole,
          floorZ: (wanted ? box.min.z : whole.min.z), backdrop: (x, y) => { const q = (y * width + x) * 4; return [BD[q], BD[q + 1], BD[q + 2]]; },
          onProgress: (phase, n, of) => onProgress?.(n, of, phase), debug: traceDebug || {} });
        const dataUrl = t.canvas.toDataURL("image/png");
        return { ok: true, width, height, preset, engine: "real", samples: t.samples, seconds: t.seconds,
          ...(sweep ? { backdrop } : {}), png: dataUrl.slice(dataUrl.indexOf(",") + 1), shotCamera, ...(glbOut || {}) };
      } finally {
        for (const m of made) m.dispose();
        env.dispose(); pmrem.dispose(); room.dispose?.();
        renderer.dispose(); renderer.forceContextLoss();
        if (explode != null && active()) setExplode(before);
      }
    }
    // studio: a soft sky/floor fill, a key that casts the floor shadow, a rim
    shot.add(new THREE.HemisphereLight(0xffffff, 0xd9dde3, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    const side = new THREE.Vector3().subVectors(cam.position, c).normalize();
    key.position.copy(c).add(new THREE.Vector3(-side.y, side.x, 0).multiplyScalar(r * 1.2)).add(new THREE.Vector3(0, 0, r * 2.4));
    key.target.position.copy(c);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -r * 1.6, right: r * 1.6, top: r * 1.6, bottom: -r * 1.6, near: 0.1, far: r * 8 });
    key.shadow.bias = -0.0004;
    shot.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xffffff, 0.9);
    rim.position.copy(c).addScaledVector(side, -r * 2).add(new THREE.Vector3(0, 0, r));
    shot.add(rim);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(r * 12, r * 12), new THREE.ShadowMaterial({ opacity: 0.16 }));
    floor.position.set(c.x, c.y, (wanted ? box.min.z : whole.min.z) - 0.02);
    floor.receiveShadow = true;
    shot.add(floor);

    try {
      // drawn at twice the size and scaled down: fine edges, small text and layer
      // lines stay crisp instead of stair-stepped
      const SS = film ? 1 : Math.min(2, Math.floor(8192 / Math.max(width, height)) || 1);
      renderer.setPixelRatio(SS);
      renderer.setSize(width, height, false);
      renderer.localClippingEnabled = true;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      if (!film) renderer.render(shot, cam);
      const out = document.createElement("canvas");
      out.width = width; out.height = height;
      const g = out.getContext("2d");
      if (sweep) {
        const grad = g.createRadialGradient(width * 0.5, height * 0.42, 0, width * 0.5, height * 0.5, Math.hypot(width, height) * 0.62);
        grad.addColorStop(0, sweep[0]); grad.addColorStop(1, sweep[1]);
        g.fillStyle = grad; g.fillRect(0, 0, width, height);
      }
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      if (film) {
        // one picture after another from one set-up scene; the sweep is painted once
        const behind = document.createElement("canvas");
        behind.width = width; behind.height = height;
        behind.getContext("2d").drawImage(out, 0, 0);
        const stand = cam.position.clone().sub(c), up = new THREE.Vector3(0, 0, 1);
        for (let i = 0; i < film.count; i++) {
          film.pose(i);
          for (const [s, m] of follows) s.matrix.copy(m.matrixWorld);
          if (film.spin) { cam.position.copy(c).add(stand.clone().applyAxisAngle(up, (film.spin * Math.PI * i) / (180 * film.count))); cam.lookAt(c); }
          renderer.render(shot, cam);
          if (sweep) { g.drawImage(behind, 0, 0); g.drawImage(renderer.domElement, 0, 0, width, height); }
          await film.draw(sweep ? out : renderer.domElement, i);
        }
        return { ok: true, width, height, frames: film.count };
      }
      g.drawImage(renderer.domElement, 0, 0, width, height);
      const dataUrl = out.toDataURL("image/png");
      return { ok: true, width, height, preset, engine: "quick", cutaway: !!cutaway, ...(sweep ? { backdrop } : {}), png: dataUrl.slice(dataUrl.indexOf(",") + 1), shotCamera, ...(glbOut || {}) };
    } finally {
      for (const m of made) m.dispose();     // the section materials are in here too
      floor.geometry.dispose(); floor.material.dispose();
      key.shadow.map?.dispose();
      env.dispose(); pmrem.dispose(); room.dispose?.();
      renderer.dispose();
      renderer.forceContextLoss();
      if (explode != null && active()) setExplode(before);
    }
  }

  function summary() {
    if (!active()) return null;
    // triangles per part (all its copies): which part makes the model heavy
    // is otherwise a guess, and one helical tube can be half of the total
    const tris = new Map();
    for (const m of modelGroup.children) {
      const inst = partOf(m);
      if (!inst || !m.geometry) continue;
      const n = m.geometry.index ? m.geometry.index.count / 3 : (m.geometry.attributes.position?.count || 0) / 3;
      tris.set(inst.name, (tris.get(inst.name) || 0) + Math.round(n));
    }
    return {
      parts: parts.map((p) => ({ name: p.name, count: p.count, triangles: tris.get(p.name) || 0, color: p.color, finish: p.finish, print: p.print,
        ...(p.buy ? { buy: p.buy } : {}), ...(p.material ? { material: p.material } : {}), ...(p.note ? { note: p.note } : {}), ...(p.kit ? { kit: p.kit } : {}), ...(p.group ? { group: p.group } : {}), ...(p.tags?.length ? { tags: p.tags } : {}) })),
      copies: instances.length,
      explode: explodeT,
      hidden: [...hidden],
      lastFit: lastFit ? { clear: lastFit.clear, clashes: lastFit.clashes.length, totalOverlap: lastFit.totalOverlap } : null,
    };
  }

  return {
    update, attach, setExplode, setHidden, fit, printItems, exportParts, partDrawing, explodedDrawing, render, meshesFor, summary, clearClashes,
    get active() { return active(); }, get parts() { return parts; }, get instances() { return instances; },
    get explode() { return explodeT; }, get hidden() { return hidden; }, get lastFit() { return lastFit; },
    get clashMeshes() { return clashGroup.children.filter((c) => c.isMesh).length; },
  };
}

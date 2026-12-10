// The Shine lab page (viewer/shine.html, brepcode.com/shine): every look in viewer/shinelab.js side by side
// on one model, all tiles turning together, so two looks can be judged against each other. The looks are
// the same code the app draws with; this page is only the stage.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { SHINE_LOOKS, SHINE_GROUPS, shineShared, shineUniforms, setShineLook, patchShine } from "./shinelab.js";

const SWATCHES = ["#c2185b", "#1e88e5", "#2e9d57", "#f2a900", "#7e57c2", "#e9e4d8", "#1d1f24"];
const SETS = Object.fromEntries(SHINE_GROUPS.map((g) => [g, SHINE_LOOKS.filter((l) => l.group === g).map((l) => l.id)]));
SETS.Glitter.unshift("plain");          // glitter is judged against plain plastic
SETS.All = SHINE_LOOKS.map((l) => l.id);
const MODELS = [["vase", "Vase"], ["cup", "Cup"], ["twist", "Twisted tower"], ["gear", "Gear"], ["box", "Rounded block"],
  ["knot", "Knot"], ["ball", "Ball"], ["card", "Card"]];

const $ = (id) => document.getElementById(id);
const state = { color: "#c2185b", amt: 1, spin: true, model: "vase", shown: new Set(SETS["Inner holo"]) };

// ---------- renderer ----------
const canvas = $("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.9;
renderer.setClearColor(0x15171c, 1);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(30, 1, 1, 2000);
const HOME = new THREE.Vector3(0, 50, 250), AIM = new THREE.Vector3(0, -9, 0);
camera.position.copy(HOME);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.target.copy(AIM);

// three lamps that shade the part and two faint ones that are mostly there for the flake to catch
[[0.5, 0.8, 0.6, 1.2], [-0.7, 0.3, 0.45, 0.45], [-0.2, 0.5, -0.9, 0.7], [0.85, 0.1, -0.4, 0.3], [0, 1, 0.05, 0.25]].forEach(([x, y, z, k]) => {
  const d = new THREE.DirectionalLight(0xffffff, k);
  d.position.set(x, y, z).normalize().multiplyScalar(300);
  scene.add(d);
});
const shared = shineShared({ up: 0, light: 0.85, wrap: 1 });

function makeMat(look) {
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide });
  const u = shineUniforms(shared);
  m.userData.u = u;
  m.onBeforeCompile = (s) => patchShine(s, u);
  m.customProgramCacheKey = () => "shinelab";
  return m;
}
function styleMat(m, look) {
  m.color.set(state.color);
  m.transparent = false; m.side = THREE.DoubleSide; m.depthWrite = true; m.opacity = 1;
  setShineLook(m, m.userData.u, look, { amt: state.amt });
}

// ---------- models (millimetres, Y up, centred) ----------
const CARD = { w: 63, h: 88, r: 4, t: 1.6 };
// a surface swept up the height: radius(angle, t) at each ring, t from 0 at the bottom to 1 at the top
function sweep(radius, { height = 90, rings = 120, around = 160, twist = 0 } = {}) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, y = -height / 2 + t * height;
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2, r = radius(a, t), b = a + twist * t;
      pos.push(Math.cos(b) * r, y, Math.sin(b) * r);
      uv.push(j / around, t);
    }
  }
  const w = around + 1;
  for (let i = 0; i < rings; i++) for (let j = 0; j < around; j++) {
    const p = i * w + j;
    idx.push(p, p + w, p + 1, p + 1, p + w, p + w + 1);
  }
  // caps: a fan to the centre line at each end
  for (const [ring, y, flip] of [[0, -height / 2, false], [rings, height / 2, true]]) {
    const c = pos.length / 3;
    pos.push(0, y, 0); uv.push(0.5, ring ? 1 : 0);
    for (let j = 0; j < around; j++) {
      const p = ring * w + j;
      if (flip) idx.push(c, p + 1, p); else idx.push(c, p, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function makeGeo(kind) {
  shared.uSlCard.value.set(kind === "card" ? CARD.w / 2 : 0, kind === "card" ? CARD.h / 2 : 0);
  if (kind === "card") {
    const { w, h, r, t } = CARD, x = w / 2, y = h / 2, sh = new THREE.Shape();
    sh.moveTo(-x + r, -y); sh.lineTo(x - r, -y); sh.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
    sh.lineTo(x, y - r); sh.absarc(x - r, y - r, r, 0, Math.PI / 2);
    sh.lineTo(-x + r, y); sh.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
    sh.lineTo(-x, -y + r); sh.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: 0.35, bevelSize: 0.35, bevelSegments: 3, curveSegments: 16 });
    g.translate(0, 0, -t / 2);
    return g;
  }
  if (kind === "box") return new RoundedBoxGeometry(62, 62, 62, 8, 7);
  if (kind === "knot") return new THREE.TorusKnotGeometry(26, 9.5, 260, 40);
  if (kind === "ball") return new THREE.SphereGeometry(38, 96, 64);
  if (kind === "twist") {
    // a five-lobed tower turning as it rises: every wall faces a different way at every height
    return sweep((a, t) => (25 - 7 * t) * (1 + 0.2 * Math.cos(5 * a)), { twist: 1.9 });
  }
  if (kind === "gear") {
    // a thick spur gear lying flat: flat tops, straight flanks, a bore
    const teeth = 14, sh = new THREE.Shape(), ro = 36, ri = 29;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2, s = (Math.PI * 2) / teeth;
      const pts = [[ri, 0], [ri, 0.2], [ro, 0.32], [ro, 0.68], [ri, 0.8]];
      for (const [r, f] of pts) { const b = a + f * s; sh[i || f ? "lineTo" : "moveTo"](Math.cos(b) * r, Math.sin(b) * r); }
    }
    sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, 0, 9, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 22, bevelEnabled: true, bevelThickness: 1.2, bevelSize: 1.2, bevelSegments: 3, curveSegments: 40 });
    g.translate(0, 0, -11); g.rotateX(-Math.PI / 2);
    return g;
  }
  // vase and cup are turned profiles; the cup is open, with a wall you can see into
  const pts = [];
  if (kind === "cup") {
    const wall = 2.4;
    pts.push(new THREE.Vector2(0.001, -38));
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector2(24 + 10 * t + 2 * Math.sin(t * 3.1), -38 + t * 80)); }
    for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; pts.push(new THREE.Vector2(34 - wall / 2 + Math.cos(a) * wall / 2 + 2 * Math.sin(3.1), 42 + Math.sin(a) * wall / 2)); }
    for (let i = 40; i >= 0; i--) { const t = i / 40; pts.push(new THREE.Vector2(24 + 10 * t + 2 * Math.sin(t * 3.1) - wall, Math.max(-38 + wall, -38 + t * 80))); }
    pts.push(new THREE.Vector2(0.001, -38 + wall));
    return new THREE.LatheGeometry(pts, 128);
  }
  for (let i = 0; i <= 80; i++) {
    const t = i / 80, y = -45 + t * 90;
    const r = 22 + 13 * Math.sin(t * Math.PI * 1.15 + 0.25) - 9 * t * t + 3 * Math.sin(t * 9);
    pts.push(new THREE.Vector2(Math.max(r, 6), y));
  }
  pts.unshift(new THREE.Vector2(0.001, -45));
  return new THREE.LatheGeometry(pts, 128);
}

const group = new THREE.Group();
scene.add(group);
const meshes = new Map();
let geo = makeGeo(state.model);
for (const l of SHINE_LOOKS) {
  const mesh = new THREE.Mesh(geo, makeMat(l));
  mesh.visible = false;
  styleMat(mesh.material, l);
  group.add(mesh);
  meshes.set(l.id, mesh);
}
function restyle() { for (const l of SHINE_LOOKS) styleMat(meshes.get(l.id).material, l); }

// ---------- UI ----------
const grid = $("grid"), tiles = new Map();
for (const l of SHINE_LOOKS) {
  const t = document.createElement("div");
  t.className = "tile";
  const cap = document.createElement("div"); cap.className = "cap";
  const b1 = document.createElement("b"); b1.textContent = l.name;
  const sm = document.createElement("small"); sm.textContent = l.note;
  cap.append(b1, sm); t.append(cap);
  tiles.set(l.id, t);
  const b = document.createElement("button");
  b.textContent = l.name; b.className = state.shown.has(l.id) ? "on" : ""; b.dataset.id = l.id;
  b.onclick = () => {
    if (state.shown.has(l.id)) { if (state.shown.size > 1) state.shown.delete(l.id); } else state.shown.add(l.id);
    b.classList.toggle("on", state.shown.has(l.id));
    layout();
  };
  $("chips").append(b);
}
function setModel(kind) {
  if (kind === state.model) return;
  state.model = kind; $("model").value = kind;
  const old = geo; geo = makeGeo(kind);
  for (const mesh of meshes.values()) mesh.geometry = geo;
  old.dispose();
  group.rotation.set(0, 0, 0);
}
for (const name of Object.keys(SETS)) {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => {
    state.shown = new Set(SETS[name]);
    for (const c of $("chips").children) c.classList.toggle("on", state.shown.has(c.dataset.id));
    // the card looks are drawn for the card; the others read best on a solid
    if (name === "Holo cards") setModel("card");
    else if (state.model === "card" && name !== "All") setModel("vase");
    layout();
  };
  $("sets").append(b);
}
for (const [value, label] of MODELS) {
  const o = document.createElement("option"); o.value = value; o.textContent = label;
  $("model").append(o);
}
$("model").value = state.model;
$("model").onchange = (e) => setModel(e.target.value);

function layout() {
  $("stage").style.top = $("bar").offsetHeight + "px";
  grid.replaceChildren(...SHINE_LOOKS.filter((l) => state.shown.has(l.id)).map((l) => tiles.get(l.id)));
  const n = state.shown.size, wide = $("stage").clientWidth >= $("stage").clientHeight;
  const cols = n <= 3 ? (wide ? n : 1) : Math.ceil(n / (n > 10 ? 3 : 2));
  grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
  renderer.setSize($("stage").clientWidth, $("stage").clientHeight, false);
}
addEventListener("resize", layout);

for (const hex of SWATCHES) {
  const b = document.createElement("button");
  b.className = "sw" + (hex === state.color ? " on" : ""); b.style.background = hex; b.title = hex;
  b.onclick = () => setColor(hex);
  b.dataset.hex = hex;
  $("swatches").append(b);
}
function setColor(hex) {
  state.color = hex; $("pick").value = hex;
  for (const b of $("swatches").children) b.classList.toggle("on", b.dataset.hex === hex);
  restyle();
}
$("pick").oninput = (e) => setColor(e.target.value);
const dial = (id, set) => {
  $(id).oninput = (e) => { const v = +e.target.value / 100; $(id + "-o").textContent = v.toFixed(1) + "×"; set(v); };
};
dial("amt", (v) => { state.amt = v; shared.uSlAmt.value = v; restyle(); });
dial("clr", (v) => { shared.uSlClarity.value = v; });
dial("viv", (v) => { shared.uSlVivid.value = v; });
$("spin").onclick = () => { state.spin = !state.spin; $("spin").classList.toggle("on", state.spin); };
$("reset").onclick = () => { camera.position.copy(HOME); controls.target.copy(AIM); group.rotation.set(0, 0, 0); };

// ---------- frame ----------
let last = performance.now(), spinT = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (state.spin && state.model === "card") {
    // a card is tilted back and forth in the hand, not spun
    spinT += dt;
    group.rotation.set(Math.sin(spinT * 0.9) * 0.28, Math.sin(spinT * 0.6) * 0.75, 0);
  } else if (state.spin) group.rotation.y += dt * 0.45;
  controls.update();

  const H = canvas.clientHeight, box = canvas.getBoundingClientRect();
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  for (const [id, tile] of tiles) {
    if (!state.shown.has(id)) continue;
    const r = tile.getBoundingClientRect();
    const x = r.left - box.left, y = H - (r.bottom - box.top);
    renderer.setViewport(x, y, r.width, r.height);
    renderer.setScissor(x, y, r.width, r.height);
    camera.aspect = r.width / r.height;
    // a tall tile widens the lens so the model keeps its width instead of being cropped
    camera.fov = camera.aspect >= 1 ? 30 : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI / 12) / camera.aspect));
    camera.updateProjectionMatrix();
    const mesh = meshes.get(id);
    mesh.visible = true;
    renderer.render(scene, camera);
    mesh.visible = false;
  }
  requestAnimationFrame(frame);
}
layout();
requestAnimationFrame(frame);
window.__shineLab = { state, meshes, renderer, shared };

// MADOS Drop: the hidden game in MADOS studio. Pieces of MADOS blocks fall
// into a 5 x 5 well. Three or more of one colour in a row (any way: across,
// deep or up) CLICK, then fold into each other, click click click, and pop.
// A hinge block is two-tone (half one colour, half another) and counts as
// both: catch a line of each colour through it and they both fold, a DOUBLE
// FOLD. Just a fun game: nothing is printed or saved but the best score.
//
// Found by clicking the studio's logo 5 times, or typing "drop".

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const W = 5, D = 5, H = 12;
const MATCH = 3;          // this many of a colour in a row fold away
const LOCK = 0.45;        // seconds a landed piece waits before it locks
const BEST_KEY = "mados-drop-best";

const COLORS = [
  { name: "yellow", hex: 0xffbe3b, css: "#ffbe3b" },
  { name: "blue", hex: 0x3d8bfd, css: "#3d8bfd" },
  { name: "red", hex: 0xff5c6c, css: "#ff5c6c" },
  { name: "green", hex: 0x3ccf7a, css: "#3ccf7a" },
];
const SHAPES = {
  I3: [[0, 0, 0], [1, 0, 0], [2, 0, 0]],
  L3: [[0, 0, 0], [1, 0, 0], [0, 0, 1]],
  O4: [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]],
  T4: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 0, 1]],
  L4: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 0, 1]],
  S4: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [2, 0, 1]],
  D2: [[0, 0, 0], [1, 0, 0]],
};
const NORMAL = ["I3", "L3", "O4", "T4", "L4", "S4", "D2", "I3", "L3", "D2"];
const HINGED = ["D2", "L3", "I3"];

// ------------------------------------------------------------------ look
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const css = document.createElement("style");
  css.textContent = `
  #mdrop { position: fixed; inset: 0; z-index: 150010; background: #0b0f16; color: #dfe6f3; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; user-select: none; }
  #mdrop *, #mdrop *::before, #mdrop *::after { box-sizing: border-box; }
  #mdrop canvas.md-gl { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none;
    background: radial-gradient(ellipse at 50% 30%, #1d2740, #0b0f16 72%); }
  #mdrop .md-hud { position: absolute; left: 16px; top: 14px; display: grid; gap: 10px; pointer-events: none; }
  #mdrop .md-title { font: 800 22px system-ui, sans-serif; letter-spacing: .5px; }
  #mdrop .md-title b { color: #ffbe3b; }
  #mdrop .md-stats { display: grid; grid-template-columns: auto auto; gap: 2px 14px; background: rgba(13,19,32,.72); border: 1px solid #26314a; border-radius: 12px; padding: 10px 14px; }
  #mdrop .md-stats span { color: #8ea0c0; font-size: 12px; }
  #mdrop .md-stats b { font: 700 18px system-ui, sans-serif; text-align: right; font-variant-numeric: tabular-nums; }
  #mdrop .md-next { background: rgba(13,19,32,.72); border: 1px solid #26314a; border-radius: 12px; padding: 8px 10px 4px; width: 150px; }
  #mdrop .md-next span { color: #8ea0c0; font-size: 12px; }
  #mdrop .md-next canvas { display: block; width: 130px; height: 96px; }
  #mdrop .md-help { position: absolute; right: 16px; top: 60px; background: rgba(13,19,32,.72); border: 1px solid #26314a; border-radius: 12px; padding: 10px 14px; font-size: 12.5px; color: #b8c6e0; pointer-events: none; }
  #mdrop .md-help kbd { display: inline-block; min-width: 20px; text-align: center; padding: 0 5px; margin-right: 3px; border: 1px solid #3a4866; border-bottom-width: 2px; border-radius: 5px; font: 600 11.5px system-ui, sans-serif; color: #dfe6f3; background: #121a2b; }
  #mdrop .md-help div { margin: 3px 0; }
  #mdrop .md-top { position: absolute; right: 12px; top: 12px; display: flex; gap: 8px; }
  #mdrop button { font: 600 13px system-ui, sans-serif; cursor: pointer; border-radius: 10px; padding: 8px 14px; border: 1px solid #26314a; background: #0d1320; color: #d8e2f5; }
  #mdrop button.pri { background: #ffbe3b; border-color: #ffbe3b; color: #1a1300; font-weight: 800; }
  #mdrop .md-call { position: absolute; left: 50%; top: 22%; transform: translateX(-50%); text-align: center; pointer-events: none; }
  #mdrop .md-call div { font: 900 44px system-ui, sans-serif; letter-spacing: 1px; color: #fff; text-shadow: 0 3px 0 rgba(0,0,0,.35), 0 0 24px rgba(255,190,59,.45);
    animation: md-pop .9s ease-out forwards; white-space: nowrap; }
  #mdrop .md-call div.big { font-size: 58px; color: #ffbe3b; }
  #mdrop .md-call div.small { font-size: 28px; color: #9fc0ff; }
  @keyframes md-pop { 0% { transform: scale(.4); opacity: 0; } 18% { transform: scale(1.15); opacity: 1; } 30% { transform: scale(1); } 75% { opacity: 1; } 100% { transform: translateY(-30px); opacity: 0; } }
  #mdrop .md-float { position: absolute; font: 800 20px system-ui, sans-serif; color: #fff; pointer-events: none; text-shadow: 0 2px 0 rgba(0,0,0,.4); animation: md-rise 1s ease-out forwards; transform: translate(-50%, -50%); }
  @keyframes md-rise { from { opacity: 1; margin-top: 0; } to { opacity: 0; margin-top: -60px; } }
  #mdrop .md-panel { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(8,11,18,.55); backdrop-filter: blur(2px); }
  #mdrop .md-panel[hidden] { display: none; }
  #mdrop .md-card { width: min(440px, 92vw); background: #111827; border: 1px solid #2a3653; border-radius: 18px; padding: 22px 24px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
  #mdrop .md-card h2 { margin: 0 0 4px; font: 900 34px system-ui, sans-serif; }
  #mdrop .md-card h2 b { color: #ffbe3b; }
  #mdrop .md-card p { margin: 8px 0; color: #b8c6e0; }
  #mdrop .md-card .md-row { display: flex; gap: 10px; justify-content: center; margin-top: 16px; flex-wrap: wrap; }
  #mdrop .md-card .md-score { font: 900 46px system-ui, sans-serif; color: #ffbe3b; margin: 6px 0 0; }
  #mdrop .md-swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; vertical-align: -1px; margin: 0 1px; }
  #mdrop .md-pad { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); display: none; gap: 6px; }
  #mdrop .md-pad button { min-width: 46px; padding: 10px 8px; font-size: 16px; }
  @media (pointer: coarse) { #mdrop .md-pad { display: flex; } #mdrop .md-help { display: none; } }
  @media (max-width: 760px) { #mdrop .md-help { display: none; } }
  `;
  document.head.appendChild(css);
}

// the block faces: 2 x 2 joint squares, MADOS's \ and / checkerboard
function faceTexture(css) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = css; g.fillRect(0, 0, 128, 128);
  g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(0, 0, 128, 6); g.fillRect(0, 0, 6, 128);
  g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(0, 122, 128, 6); g.fillRect(122, 0, 6, 128);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    const x = 17 + i * 54, y = 17 + j * 54, s = 40;
    g.fillStyle = "rgba(0,0,0,.26)"; g.fillRect(x, y, s, s);
    g.strokeStyle = "rgba(255,255,255,.38)"; g.lineWidth = 5; g.lineCap = "round";
    g.beginPath();
    if ((i + j) % 2) { g.moveTo(x + 8, y + 8); g.lineTo(x + s - 8, y + s - 8); } else { g.moveTo(x + s - 8, y + 8); g.lineTo(x + 8, y + s - 8); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ----------------------------------------------------------------- sound
// clicks only: short filtered noise, never a tone
let ac = null, muted = false;
function snd(pitch = 1, vol = 0.5, len = 0.03) {
  if (muted) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    const n = Math.max(1, Math.floor(ac.sampleRate * len)), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 2000 * pitch; f.Q.value = 2.5;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(f).connect(g).connect(ac.destination);
    src.start();
  } catch { /* no audio */ }
}
const sClick = (k = 0) => snd(1.1 + k * 0.18, 0.55, 0.022);
const sClack = () => { snd(0.35, 0.9, 0.06); snd(1.4, 0.25, 0.02); };
const sMove = () => snd(2.2, 0.12, 0.012);
const sPop = () => { snd(0.25, 0.9, 0.14); snd(0.7, 0.5, 0.08); };

// ================================================================== game
export function openMadosDrop(opts = {}) {
  style();
  document.getElementById("mdrop")?.remove();
  const el = document.createElement("div");
  el.id = "mdrop";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "MADOS Drop");
  el.innerHTML = `
    <canvas class="md-gl" aria-label="The well: drag to look around"></canvas>
    <div class="md-hud">
      <div class="md-title">MADOS <b>Drop</b></div>
      <div class="md-stats"><span>Score</span><b data-s>0</b><span>Level</span><b data-l>1</b><span>Folded</span><b data-f>0</b><span>Best</span><b data-b>0</b></div>
      <div class="md-next"><span>Next</span><canvas width="260" height="192"></canvas></div>
    </div>
    <div class="md-top"><button type="button" data-k="viewL" title="Turn the well left (Z)">&#x27F2; Turn</button><button type="button" data-k="viewR" title="Turn the well right (X)">Turn &#x27F3;</button><button type="button" data-a="mute" title="Sound on or off (M)">Sound on</button><button type="button" data-a="pause" title="Pause (Esc)">Pause</button><button type="button" data-a="close" title="Back to the studio">&times;</button></div>
    <div class="md-help">
      <div><kbd>&larr;</kbd><kbd>&rarr;</kbd> left / right</div>
      <div><kbd>&uarr;</kbd><kbd>&darr;</kbd> back / forward</div>
      <div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> the same</div>
      <div><kbd>Q</kbd><kbd>E</kbd> turn it</div>
      <div><kbd>R</kbd><kbd>F</kbd> tip it over</div>
      <div><kbd>Enter</kbd> hold to drop faster</div>
      <div><kbd>Space</kbd> drop it now</div>
      <div><kbd>Z</kbd><kbd>X</kbd> turn the well</div>
      <div><kbd>Esc</kbd> pause</div>
      <div style="color:#8ea0c0;margin-top:6px">Or drag to look round it</div>
    </div>
    <div class="md-call" data-call></div>
    <div class="md-pad">
      <button type="button" data-k="left">&larr;</button><button type="button" data-k="back">&uarr;</button><button type="button" data-k="fwd">&darr;</button><button type="button" data-k="right">&rarr;</button>
      <button type="button" data-k="viewL">&#x27F2;</button><button type="button" data-k="viewR">&#x27F3;</button><button type="button" data-k="turn">Turn</button><button type="button" data-k="tip">Tip</button><button type="button" data-k="drop">Drop</button>
    </div>
    <div class="md-panel" data-panel></div>`;
  document.body.appendChild(el);
  const q = (s) => el.querySelector(s);
  const panel = q("[data-panel]"), callEl = q("[data-call]");

  // ---------------------------------------------------------- the scene
  const canvas = q("canvas.md-gl");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe4ecff, 0x1a2030, 1.15));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(4, 12, 7); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc0ff, 0.5); rim.position.set(-6, 4, -5); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  camera.position.set(5.5, 14.5, 12.5);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, H / 2, 0);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 9; controls.maxDistance = 32;
  controls.minPolarAngle = 0.15; controls.maxPolarAngle = 1.35;

  // keep the whole well in view, from wherever the camera looks
  function fitView() {
    const r = Math.hypot(W / 2, H / 2, D / 2) + 0.6;
    const half = (camera.fov * Math.PI) / 360;
    const dist = r / Math.sin(Math.min(half, Math.atan(Math.tan(half) * camera.aspect)));
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.minDistance = dist * 0.6; controls.maxDistance = dist * 1.8;
  }
  const cellPos = (x, y, z, v = new THREE.Vector3()) => v.set(x - (W - 1) / 2, y + 0.5, z - (D - 1) / 2);

  // the well: floor squares, its edges and a line near the top
  {
    const g = new THREE.Group();
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, D), new THREE.MeshStandardMaterial({ color: 0x1c2539, roughness: 0.95 }));
    floor.position.y = -0.1; g.add(floor);
    const pts = [];
    for (let i = 0; i <= W; i++) pts.push(i - W / 2, 0.01, -D / 2, i - W / 2, 0.01, D / 2);
    for (let j = 0; j <= D; j++) pts.push(-W / 2, 0.01, j - D / 2, W / 2, 0.01, j - D / 2);
    // faint squares up the back walls
    for (let y = 1; y <= H; y++) pts.push(-W / 2, y, -D / 2, W / 2, y, -D / 2, -W / 2, y, -D / 2, -W / 2, y, D / 2);
    for (let i = 1; i < W; i++) pts.push(i - W / 2, 0, -D / 2, i - W / 2, H, -D / 2);
    for (let j = 1; j < D; j++) pts.push(-W / 2, 0, j - D / 2, -W / 2, H, j - D / 2);
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x2a3756, transparent: true, opacity: 0.7 })));
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, D)), new THREE.LineBasicMaterial({ color: 0x5c6f96 }));
    box.position.y = H / 2; g.add(box);
    const dz = [-W / 2, H - 2, -D / 2, W / 2, H - 2, -D / 2, W / 2, H - 2, -D / 2, W / 2, H - 2, D / 2, W / 2, H - 2, D / 2, -W / 2, H - 2, D / 2, -W / 2, H - 2, D / 2, -W / 2, H - 2, -D / 2];
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.Float32BufferAttribute(dz, 3));
    g.add(new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ color: 0xff5c6c, transparent: true, opacity: 0.45 })));
    scene.add(g);
  }

  // blocks
  const BOX = new THREE.BoxGeometry(0.96, 0.96, 0.96);
  const HALF = new THREE.BoxGeometry(0.96, 0.47, 0.96);
  const KNUCKLE = new THREE.CylinderGeometry(0.13, 0.13, 0.3, 16);
  const mats = COLORS.map((c) => new THREE.MeshStandardMaterial({ map: faceTexture(c.css), roughness: 0.5, metalness: 0.04 }));
  const knuckleMats = COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c.hex, roughness: 0.35, metalness: 0.2 }));
  function blockMesh(colors) {
    if (colors.length === 1) return new THREE.Mesh(BOX, mats[colors[0]]);
    // a hinge block: two half blocks on a three-knuckle hinge, one per colour
    const g = new THREE.Group();
    const a = new THREE.Mesh(HALF, mats[colors[0]]); a.position.y = 0.245;
    const b = new THREE.Mesh(HALF, mats[colors[1]]); b.position.y = -0.245;
    g.add(a, b);
    [0, 1, 0].forEach((k, i) => {
      const n = new THREE.Mesh(KNUCKLE, knuckleMats[colors[k]]);
      n.rotation.z = Math.PI / 2;
      n.position.set(-0.32 + i * 0.32, 0, 0.5);
      g.add(n);
    });
    return g;
  }
  const disposeMats = (m) => m.traverse((o) => { if (o.material?.userData.clone) o.material.dispose(); });

  // ghost: where the piece lands
  const ghostMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 });
  const ghostGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.96, 0.96, 0.96));
  const ghosts = Array.from({ length: 4 }, () => { const l = new THREE.LineSegments(ghostGeo, ghostMat); l.visible = false; scene.add(l); return l; });

  // -------------------------------------------------------------- state
  let grid, piece, next, score, level, folded, best, state, paused, fallT, lockT, lockMoves, soft;
  try { best = +localStorage.getItem(BEST_KEY) || 0; } catch { best = 0; }
  const idx = (x, y, z) => (y * D + z) * W + x;
  const inside = (x, y, z) => x >= 0 && x < W && z >= 0 && z < D && y >= 0;
  const at = (x, y, z) => (y >= H ? null : grid[idx(x, y, z)]);
  const rnd = (n) => Math.floor(Math.random() * n);

  function makePiece() {
    const nColors = level >= 3 ? 4 : 3;
    const hinged = Math.random() < 0.2;
    const shape = SHAPES[(hinged ? HINGED : NORMAL)[rnd((hinged ? HINGED : NORMAL).length)]];
    const a = rnd(nColors);
    let b = rnd(nColors - 1); if (b >= a) b++;
    const blocks = shape.map((o) => ({ o: [...o], colors: [Math.random() < 0.55 ? a : b] }));
    if (hinged) blocks[rnd(blocks.length)].colors = [a, b];
    return { blocks };
  }
  function fits(blocks, pos) {
    for (const b of blocks) {
      const x = pos[0] + b.o[0], y = pos[1] + b.o[1], z = pos[2] + b.o[2];
      if (!inside(x, y, z) || at(x, y, z)) return false;
    }
    return true;
  }
  const add = (p, d) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]];

  function spawn() {
    const p = next || makePiece();
    next = makePiece();
    drawNext();
    const hi = [0, 1, 2].map((a) => Math.max(...p.blocks.map((b) => b.o[a])));
    p.pos = [Math.floor((W - 1 - hi[0]) / 2), H - 1 - hi[1], Math.floor((D - 1 - hi[2]) / 2)];
    if (!fits(p.blocks, p.pos)) return gameOver();
    for (const b of p.blocks) {
      b.mesh = blockMesh(b.colors);
      cellPos(p.pos[0] + b.o[0], p.pos[1] + b.o[1] + 1.5, p.pos[2] + b.o[2], b.mesh.position);
      scene.add(b.mesh);
    }
    piece = p;
    fallT = 0; lockT = 0; lockMoves = 0;
    state = "play";
  }

  // turn the whole well a quarter at a time (the camera swings round it); the
  // moves follow the view, so left is always left on screen
  let viewTurn = null;
  function turnView(dir) {
    const off = camera.position.clone().sub(controls.target);
    const az = Math.atan2(off.x, off.z);
    const base = viewTurn ? viewTurn.to : az;
    // land on the next quarter, a little off a side like the opening view (at
    // 45 degrees, on a corner, left and forward would be a toss-up)
    const q = Math.PI / 2, OFF = Math.atan2(5.5, 12.5), snap = Math.round((base - OFF) / q) * q + OFF;
    viewTurn = { from: az, to: snap + dir * q, t: 0 };
    if (Math.abs(snap - base) > 0.05 && Math.sign(snap - base) === dir) viewTurn.to = snap;
    sMove();
  }
  // moves, relative to where the camera looks (snapped to the well's sides)
  function viewAxes() {
    const f = camera.getWorldDirection(new THREE.Vector3());
    const fwd = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0, 0] : [0, 0, Math.sign(f.z)];
    return { fwd, right: [-fwd[2], 0, fwd[0]] };
  }
  function tryMove(d) {
    if (state !== "play" || paused || !piece) return false;
    const np = add(piece.pos, d);
    if (!fits(piece.blocks, np)) return false;
    piece.pos = np;
    if (lockT > 0 && lockMoves++ < 12) lockT = 0;
    sMove();
    return true;
  }
  const KICKS = [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [2, 0, 0], [-2, 0, 0], [0, 0, 2], [0, 0, -2], [0, 2, 0]];
  function tryTurn(axis, sign) {
    if (state !== "play" || paused || !piece) return false;
    const qt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), sign * Math.PI / 2);
    const pv = piece.blocks[piece.blocks.length > 2 ? 1 : 0].o;
    const turned = piece.blocks.map((b) => {
      const v = new THREE.Vector3(b.o[0] - pv[0], b.o[1] - pv[1], b.o[2] - pv[2]).applyQuaternion(qt);
      return { ...b, o: [Math.round(v.x) + pv[0], Math.round(v.y) + pv[1], Math.round(v.z) + pv[2]] };
    });
    for (const k of KICKS) {
      const np = add(piece.pos, k);
      if (fits(turned, np)) {
        piece.blocks.forEach((b, i) => { b.o = turned[i].o; b.mesh.quaternion.premultiply(qt); });
        piece.pos = np;
        if (lockT > 0 && lockMoves++ < 12) lockT = 0;
        sMove();
        return true;
      }
    }
    return false;
  }
  function hardDrop() {
    if (state !== "play" || paused || !piece) return;
    while (fits(piece.blocks, add(piece.pos, [0, -1, 0]))) { piece.pos[1]--; score += 2; }
    lock();
  }
  function lock() {
    const p = piece;
    piece = null;
    for (const b of p.blocks) {
      const x = p.pos[0] + b.o[0], y = p.pos[1] + b.o[1], z = p.pos[2] + b.o[2];
      cellPos(x, y, z, b.mesh.position);
      if (y >= H) { scene.remove(b.mesh); continue; }
      grid[idx(x, y, z)] = { colors: b.colors, mesh: b.mesh };
    }
    for (const g of ghosts) g.visible = false;
    sClack();
    state = "busy";
    // a block left above the well top: game over
    if (p.blocks.some((b) => p.pos[1] + b.o[1] >= H)) return gameOver();
    resolve().catch((e) => console.error("MADOS Drop:", e));
  }

  // ------------------------------------------------------------ matches
  function findRuns() {
    const runs = [], seen = new Set(), dims = [W, H, D];
    for (let ax = 0; ax < 3; ax++) {
      const [o1, o2] = [0, 1, 2].filter((a) => a !== ax);
      for (let i = 0; i < dims[o1]; i++) for (let j = 0; j < dims[o2]; j++) {
        const line = [];
        for (let t = 0; t < dims[ax]; t++) {
          const c = [0, 0, 0]; c[ax] = t; c[o1] = i; c[o2] = j;
          line.push({ x: c[0], y: c[1], z: c[2], cell: at(c[0], c[1], c[2]) });
        }
        for (let col = 0; col < COLORS.length; col++) {
          let run = [];
          const flush = () => {
            if (run.length >= MATCH) {
              const key = run.map((r) => `${r.x},${r.y},${r.z}`).join("|");
              if (!seen.has(key)) { seen.add(key); runs.push({ color: col, axis: ax, cells: run }); }
            }
            run = [];
          };
          for (const it of line) { if (it.cell && it.cell.colors.includes(col)) run.push(it); else flush(); }
          flush();
        }
      }
    }
    return runs;
  }

  // the timeline: tweens advance in the frame loop (and stop when paused)
  const tweens = new Set();
  const tween = (sec, fn) => new Promise((res) => tweens.add({ t: 0, sec, fn, res }));
  const wait = (sec) => tween(sec, () => {});
  const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
  const particles = [];

  function call(text, cls = "") {
    const d = document.createElement("div");
    d.textContent = text;
    if (cls) d.className = cls;
    callEl.appendChild(d);
    setTimeout(() => d.remove(), 950);
  }
  function floatText(text, pos, color = "#fff") {
    const v = pos.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    const d = document.createElement("div");
    d.className = "md-float";
    d.textContent = text;
    d.style.color = color;
    d.style.left = `${(v.x + 1) / 2 * r.width}px`;
    d.style.top = `${(1 - v.y) / 2 * r.height}px`;
    el.appendChild(d);
    setTimeout(() => d.remove(), 1000);
  }
  function burst(pos, color) {
    const m = new THREE.MeshStandardMaterial({ color: COLORS[color].hex, roughness: 0.4 });
    m.userData.clone = true;
    for (let i = 0; i < 10; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), m);
      s.position.copy(pos);
      s.userData.v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.4, Math.random() - 0.5).multiplyScalar(7);
      s.userData.life = 0.7;
      scene.add(s);
      particles.push(s);
    }
  }
  const glowOf = (mesh) => {
    const list = [];
    mesh.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      o.material.userData.clone = true;
      o.material.emissive = new THREE.Color(0xffffff);
      o.material.emissiveIntensity = 0;
      list.push(o.material);
    });
    return list;
  };

  async function clearRuns(runs, chain) {
    const all = new Map();
    const key = (it) => `${it.x},${it.y},${it.z}`;
    for (const r of runs) for (const it of r.cells) all.set(key(it), it);
    // hinge blocks that close lines of both their colours
    let doubles = 0;
    for (const it of all.values()) {
      if (it.cell.colors.length < 2) continue;
      const cs = new Set(runs.filter((r) => r.cells.some((c) => key(c) === key(it))).map((r) => r.color));
      if (cs.size >= 2) doubles++;
    }
    // 1. CLICK: everything matched flashes, three quick clicks
    const glows = [...all.values()].map((it) => glowOf(it.cell.mesh)).flat();
    call(doubles ? "CLICK CLICK!" : "CLICK!", "small");
    sClick(0); setTimeout(() => sClick(1), 70); setTimeout(() => sClick(2), 140);
    const base = new Map([...all.values()].map((it) => [it, it.cell.mesh.scale.x]));
    await tween(0.32, (p) => {
      const s = Math.sin(p * Math.PI * 3);
      for (const m of glows) m.emissiveIntensity = 0.55 * Math.abs(s);
      for (const it of all.values()) it.cell.mesh.scale.setScalar(base.get(it) * (1 + 0.07 * Math.abs(s)));
    });
    for (const m of glows) m.emissiveIntensity = 0.25;

    // 2. FOLD: each line folds in on its middle block, click click click
    const owner = new Map();
    for (const r of runs) for (const it of r.cells) if (!owner.has(key(it))) owner.set(key(it), r);
    const plans = [];
    const loose = [];
    for (const r of runs) {
      const own = r.cells.filter((it) => owner.get(key(it)) === r);
      const contiguous = own.length >= 2 && own.every((it, i) => i === 0 || [it.x - own[i - 1].x, it.y - own[i - 1].y, it.z - own[i - 1].z][r.axis] === 1);
      if (!contiguous) { loose.push(...own.map((it) => ({ it, color: r.color }))); continue; }
      const n = own.length, m = Math.floor((n - 1) / 2);
      const steps = [];
      for (let s = 0; ; s++) {
        const pair = [];
        if (s < m) pair.push([own[s], own[s + 1]]);
        if (n - 1 - s > m) pair.push([own[n - 1 - s], own[n - 2 - s]]);
        if (!pair.length) break;
        steps.push(pair);
      }
      plans.push({ r, own, anchor: own[m], steps });
    }
    const nSteps = Math.max(0, ...plans.map((p) => p.steps.length));
    if (nSteps) call(nSteps > 1 ? "FOLD!" : "FOLD", "");
    for (let s = 0; s < nSteps; s++) {
      const folds = [];
      for (const p of plans) for (const [from, to] of p.steps[s] || []) {
        const cs = cellPos(from.x, from.y, from.z), ct = cellPos(to.x, to.y, to.z);
        const d = ct.clone().sub(cs).normalize();
        const u = p.r.axis === 1 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const edge = cs.clone().add(ct).multiplyScalar(0.5).addScaledVector(u, 0.5);
        const axis = new THREE.Vector3().crossVectors(u, d).normalize();
        folds.push({ mesh: from.cell.mesh, target: to.cell.mesh, cs, edge, axis, q0: from.cell.mesh.quaternion.clone(), s0: from.cell.mesh.scale.x, t0: to.cell.mesh.scale.x });
      }
      sClick(s * 1.2 + 1);
      const qq = new THREE.Quaternion();
      await tween(0.15, (p) => {
        const e = ease(p);
        for (const f of folds) {
          qq.setFromAxisAngle(f.axis, Math.PI * e);
          f.mesh.position.copy(f.cs).sub(f.edge).applyQuaternion(qq).add(f.edge);
          f.mesh.quaternion.copy(qq).multiply(f.q0);
          f.mesh.scale.setScalar(f.s0 * (1 - 0.8 * e));
          f.target.scale.setScalar(f.t0 * (1 + 0.12 * Math.sin(p * Math.PI)));
        }
      });
      for (const f of folds) { f.mesh.visible = false; f.target.scale.setScalar(f.t0); }
    }

    // 3. POP: the folded stack squashes and pops
    const anchors = [...plans.map((p) => ({ it: p.anchor, color: p.r.color })), ...loose];
    sPop();
    const a0 = anchors.map((a) => a.it.cell.mesh.scale.clone());
    await tween(0.18, (p) => {
      anchors.forEach((a, i) => {
        const s = p < 0.5 ? 1 + p : 1.5 * (1 - (p - 0.5) * 2);
        a.it.cell.mesh.scale.set(a0[i].x * s * 1.1, a0[i].y * Math.max(0.05, 1 - p * 1.6), a0[i].z * s * 1.1);
      });
    });
    for (const a of anchors) burst(cellPos(a.it.x, a.it.y, a.it.z), a.color);

    // score
    let gain = all.size * 10 * chain;
    for (const r of runs) gain += Math.max(0, r.cells.length - MATCH) * 20 * chain;
    if (doubles) gain += 150 * chain;
    score += gain;
    folded += all.size;
    level = 1 + Math.floor(folded / 24);
    const mid = new THREE.Vector3();
    for (const it of all.values()) mid.add(cellPos(it.x, it.y, it.z));
    mid.divideScalar(all.size);
    floatText(`+${gain}`, mid, COLORS[runs[0].color].css);
    if (doubles) setTimeout(() => call("DOUBLE FOLD!", "big"), 120);
    else if (chain > 1) setTimeout(() => call(`CHAIN x${chain}`, "big"), 120);
    hud();

    // gone
    for (const it of all.values()) {
      scene.remove(it.cell.mesh);
      disposeMats(it.cell.mesh);
      grid[idx(it.x, it.y, it.z)] = null;
    }
  }

  // blocks with nothing under them drop down
  async function settle() {
    const moves = [];
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      let ny = 0;
      for (let y = 0; y < H; y++) {
        const c = grid[idx(x, y, z)];
        if (!c) continue;
        if (y !== ny) { grid[idx(x, ny, z)] = c; grid[idx(x, y, z)] = null; moves.push({ mesh: c.mesh, from: cellPos(x, y, z), to: cellPos(x, ny, z) }); }
        ny++;
      }
    }
    if (!moves.length) return false;
    await tween(0.22, (p) => { const e = p * p; for (const m of moves) m.mesh.position.lerpVectors(m.from, m.to, e); });
    sClack();
    return true;
  }

  async function resolve() {
    let chain = 1;
    for (;;) {
      const runs = findRuns();
      if (!runs.length) break;
      await clearRuns(runs, chain);
      if (state === "closed") return;
      await wait(0.08);
      const moved = await settle();
      chain++;
      if (!moved) break;
    }
    if (state === "closed") return;
    spawn();
  }

  // ---------------------------------------------------------------- hud
  const hud = () => {
    q("[data-s]").textContent = score.toLocaleString();
    q("[data-l]").textContent = level;
    q("[data-f]").textContent = folded;
    q("[data-b]").textContent = Math.max(best, score).toLocaleString();
  };
  function drawNext() {
    const c = q(".md-next canvas"), g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    if (!next) return;
    const s = 30, list = next.blocks.slice().sort((a, b) => (a.o[0] + a.o[2] + a.o[1]) - (b.o[0] + b.o[2] + b.o[1]));
    const P = (x, y, z) => [(x - z) * s * 0.87, (x + z) * s * 0.5 - y * s];
    const pts = list.flatMap((b) => [P(b.o[0], b.o[1], b.o[2]), P(b.o[0] + 1, b.o[1], b.o[2] + 1), P(b.o[0], b.o[1] + 1, b.o[2])]);
    const minX = Math.min(...pts.map((p) => p[0])), maxX = Math.max(...pts.map((p) => p[0]) ) + s * 0.87;
    const minY = Math.min(...pts.map((p) => p[1])) - s, maxY = Math.max(...pts.map((p) => p[1])) + s;
    const ox = (c.width - (maxX - minX)) / 2 - minX + s * 0.4, oy = (c.height - (maxY - minY)) / 2 - minY;
    const poly = (fill, ...ps) => { g.beginPath(); ps.forEach((p, i) => (i ? g.lineTo(p[0] + ox, p[1] + oy) : g.moveTo(p[0] + ox, p[1] + oy))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1.5; g.stroke(); };
    const shade = (css, k) => { const n = parseInt(css.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
    for (const b of list) {
      const [x, y, z] = b.o, top = COLORS[b.colors[0]].css, bot = COLORS[b.colors[b.colors.length - 1]].css;
      const A = P(x, y + 1, z), B = P(x + 1, y + 1, z), C = P(x + 1, y + 1, z + 1), Dd = P(x, y + 1, z + 1);
      const E = P(x + 1, y, z), F = P(x + 1, y, z + 1), G = P(x, y, z + 1);
      const mid = (p, r) => [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2];
      // right side (x+), front side (z+): split in two for a hinge block
      poly(shade(bot, 0.72), mid(B, E), mid(C, F), F, E);
      poly(shade(top, 0.72), B, C, mid(C, F), mid(B, E));
      poly(shade(bot, 0.86), mid(Dd, G), mid(C, F), F, G);
      poly(shade(top, 0.86), Dd, C, mid(C, F), mid(Dd, G));
      poly(shade(top, 1.08), A, B, C, Dd);
    }
  }

  // -------------------------------------------------------------- panels
  const swatches = COLORS.map((c) => `<span class="md-swatch" style="background:${c.css}"></span>`).join("");
  function showPanel(html) { panel.innerHTML = `<div class="md-card">${html}</div>`; panel.hidden = false; }
  function startPanel() {
    showPanel(`<h2>MADOS <b>Drop</b></h2>
      <p>MADOS blocks fall into the well. Line up <b>${MATCH} of a colour</b> ${swatches} in a row, across, deep or straight up, and they <b>click</b> and <b>fold</b> into each other.</p>
      <p>A <b>hinge block</b> is half one colour, half another, and counts as both. Close a line of each colour through it for a <b>DOUBLE FOLD</b>.</p>
      <p style="font-size:12.5px;color:#8ea0c0">Arrows or WASD move it, Q / E turn it, R / F tip it, hold Enter to drop faster, Space drops it now, Z / X turn the well.</p>
      <div class="md-row"><button type="button" class="pri" data-a="start">Play</button></div>`);
  }
  function gameOver() {
    state = "over";
    piece = null;
    const isBest = score > best;
    if (isBest) { best = score; try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private */ } }
    hud();
    showPanel(`<h2>Stacked <b>out</b></h2>
      <div class="md-score">${score.toLocaleString()}</div>
      <p>${isBest ? "A new best!" : `Best: ${best.toLocaleString()}`} &middot; ${folded} blocks folded &middot; level ${level}</p>
      <div class="md-row"><button type="button" class="pri" data-a="start">Play again</button><button type="button" data-a="close">Back to the studio</button></div>`);
  }
  function setPause(on) {
    if (state !== "play" && state !== "busy") return;
    paused = on;
    q('[data-a="pause"]').textContent = on ? "Resume" : "Pause";
    if (on) showPanel(`<h2>Paused</h2><div class="md-row"><button type="button" class="pri" data-a="resume">Resume</button><button type="button" data-a="start">Start over</button><button type="button" data-a="close">Back to the studio</button></div>`);
    else panel.hidden = true;
  }

  function reset() {
    if (grid) for (const c of grid) if (c) { scene.remove(c.mesh); disposeMats(c.mesh); }
    if (piece) for (const b of piece.blocks) scene.remove(b.mesh);
    for (const tw of tweens) tw.res = () => {};
    tweens.clear();
    grid = new Array(W * H * D).fill(null);
    piece = null; next = null;
    score = 0; level = 1; folded = 0;
    paused = false; soft = false;
    state = "idle";
    q('[data-a="pause"]').textContent = "Pause";
    hud();
  }
  function start() {
    // a fold still running from the last game would carry on: stop it first
    const running = state === "busy";
    reset();
    if (running) state = "idle";
    panel.hidden = true;
    snd(1, 0); // wake the audio on this click
    spawn();
  }

  // --------------------------------------------------------------- input
  function act(k) {
    const { fwd, right } = viewAxes();
    const neg = (v) => v.map((n) => -n);
    if (k === "left") tryMove(neg(right));
    else if (k === "right") tryMove(right);
    else if (k === "back") tryMove(fwd);
    else if (k === "fwd") tryMove(neg(fwd));
    else if (k === "turnL") tryTurn([0, 1, 0], 1);
    else if (k === "turn" || k === "turnR") tryTurn([0, 1, 0], -1);
    else if (k === "tip") tryTurn(right, -1);
    else if (k === "tipB") tryTurn(right, 1);
    else if (k === "drop") hardDrop();
    else if (k === "viewL") turnView(-1);
    else if (k === "viewR") turnView(1);
  }
  const KEYS = {
    ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right",
    ArrowUp: "back", w: "back", W: "back", ArrowDown: "fwd", s: "fwd", S: "fwd",
    z: "viewL", Z: "viewL", x: "viewR", X: "viewR", q: "turnL", Q: "turnL", e: "turnR", E: "turnR", r: "tip", R: "tip", f: "tipB", F: "tipB", " ": "drop",
  };
  const onKey = (e) => {
    // the studio's own keys (Esc closes it) never see the game's
    e.stopPropagation();
    if (e.target?.closest?.("input, textarea, select")) return;
    const k = e.key;
    if (k === "Escape") {
      e.preventDefault();
      if (state === "play" || state === "busy") setPause(!paused);
      else close();
      return;
    }
    if (k === "m" || k === "M") { toggleMute(); return; }
    if (k === "p" || k === "P") { setPause(!paused); return; }
    if (!panel.hidden) {
      if (k === "Enter" && !e.repeat) { e.preventDefault(); panel.querySelector(".pri")?.click(); }
      return;
    }
    if (k === "Enter") { e.preventDefault(); soft = true; return; }
    const a = KEYS[k];
    if (a) { e.preventDefault(); if (a === "drop" && e.repeat) return; act(a); }
  };
  const onKeyUp = (e) => { e.stopPropagation(); if (e.key === "Enter") soft = false; };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKeyUp, true);
  const onBlur = () => { soft = false; if (state === "play") setPause(true); };
  window.addEventListener("blur", onBlur);

  function toggleMute() { muted = !muted; q('[data-a="mute"]').textContent = muted ? "Sound off" : "Sound on"; }
  el.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]");
    if (b) {
      const a = b.dataset.a;
      if (a === "start") start();
      else if (a === "resume") setPause(false);
      else if (a === "pause") setPause(!paused);
      else if (a === "mute") toggleMute();
      else if (a === "close") close();
      return;
    }
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (k) act(k);
  });

  // ---------------------------------------------------------------- loop
  let raf = 0, last = performance.now();
  const tmp = new THREE.Vector3();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && h && (canvas.width !== Math.round(w * renderer.getPixelRatio()) || canvas.height !== Math.round(h * renderer.getPixelRatio()))) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      fitView();
    }
    if (!paused) {
      if (state === "play" && piece) {
        const interval = Math.max(0.1, 0.85 - (level - 1) * 0.07) / (soft ? 12 : 1);
        fallT += dt;
        const grounded = !fits(piece.blocks, add(piece.pos, [0, -1, 0]));
        if (!grounded && fallT >= interval) {
          fallT = 0;
          piece.pos[1]--;
          if (soft) { score += 1; hud(); }
        }
        if (grounded) { lockT += dt; if (lockT >= (soft ? LOCK * 0.4 : LOCK)) lock(); }
        else lockT = 0;
      }
      for (const tw of [...tweens]) {
        tw.t += dt;
        const p = Math.min(1, tw.t / tw.sec);
        tw.fn(p);
        if (p >= 1) { tweens.delete(tw); tw.res(); }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const s = particles[i];
        s.userData.life -= dt;
        s.userData.v.y -= 18 * dt;
        s.position.addScaledVector(s.userData.v, dt);
        s.rotation.x += dt * 8; s.rotation.y += dt * 6;
        s.scale.setScalar(Math.max(0.01, s.userData.life / 0.7));
        if (s.userData.life <= 0) { scene.remove(s); s.geometry.dispose(); particles.splice(i, 1); }
      }
    }
    if (viewTurn) {
      viewTurn.t = Math.min(1, viewTurn.t + dt / 0.32);
      const e = ease(viewTurn.t), az = viewTurn.from + (viewTurn.to - viewTurn.from) * e;
      const off = camera.position.clone().sub(controls.target), r = Math.hypot(off.x, off.z);
      camera.position.set(controls.target.x + Math.sin(az) * r, camera.position.y, controls.target.z + Math.cos(az) * r);
      if (viewTurn.t >= 1) viewTurn = null;
    }
    // the falling piece glides to its cells; the ghost shows where it lands
    if (piece) {
      const k = 1 - Math.exp(-dt * 22);
      let gy = piece.pos[1];
      while (fits(piece.blocks, [piece.pos[0], gy - 1, piece.pos[2]])) gy--;
      piece.blocks.forEach((b, i) => {
        b.mesh.position.lerp(cellPos(piece.pos[0] + b.o[0], piece.pos[1] + b.o[1], piece.pos[2] + b.o[2], tmp), k);
        const gh = ghosts[i];
        if (gh) { gh.visible = gy !== piece.pos[1]; cellPos(piece.pos[0] + b.o[0], gy + b.o[1], piece.pos[2] + b.o[2], gh.position); }
      });
      for (let i = piece.blocks.length; i < ghosts.length; i++) ghosts[i].visible = false;
    }
    controls.update();
    renderer.render(scene, camera);
  }

  function close() {
    if (state === "closed") return;
    state = "closed";
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", onBlur);
    controls.dispose();
    scene.traverse((o) => { o.geometry?.dispose?.(); });
    for (const m of [...mats, ...knuckleMats]) { m.map?.dispose(); m.dispose(); }
    try { renderer.dispose(); } catch { /* fine */ }
    el.remove();
    opts.onClose?.();
  }

  reset();
  startPanel();
  raf = requestAnimationFrame(frame);
  // for play-testing from the console
  const api = { close, start, act, _camera: camera, _controls: controls, state: () => ({ state, score, level, folded, piece: piece && piece.blocks.map((b) => b.o), pos: piece?.pos }),
    _grid: () => grid, _set: (x, y, z, colors) => { const m = blockMesh(colors); cellPos(x, y, z, m.position); scene.add(m); grid[idx(x, y, z)] = { colors, mesh: m }; },
    _resolve: () => { state = "busy"; return resolve(); }, _pieceOf: (blocks) => { next = { blocks: blocks.map((b) => ({ o: b.o, colors: b.colors })) }; } };
  window.__madosDrop = api;
  return api;
}

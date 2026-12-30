// Save a clip of the model moving: the motion, the explode, or both.
//
// Every frame is drawn on purpose, at its own moment, in the product-shot look
// (viewer/assemblyview.js render()), so the video is smooth however slow the
// computer is, and the window goes on showing what it showed.

import * as THREE from "three";
import { mp4, gifWriter, storyboard } from "../src/clipfile.js";
import { mergePieces } from "./carrier.js";

export const CLIP_SIZES = { mp4: [2560, 1440, 60], gif: [800, 450, 20] };

async function videoCodec(width, height, fps, bitrate) {
  if (typeof VideoEncoder === "undefined") return null;
  // the graphics card's encoder first: it is several times faster
  for (const hardwareAcceleration of ["prefer-hardware", "no-preference"]) for (const codec of ["avc1.640034", "avc1.640033", "avc1.4d0033", "avc1.42e033", "avc1.640028", "vp09.00.51.08", "vp09.00.41.08"]) {
    const config = { codec, width, height, framerate: fps, bitrate, hardwareAcceleration,  ...(codec.startsWith("avc1") ? { avc: { format: "avc" } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* the next one */ }
  }
  return null;
}

// asm: the assembly view, motion: the play bar, ownerOf(mesh): which body.
export async function makeClip({ asm, motion, modelGroup, ownerOf, what = "motion", format = "mp4", width = null, height = null, fps = null, spin = false, backdrop = null, onProgress = null, stopped = () => false }) {
  const moves = motion.ready, parts = asm.active;
  if (what !== "explode" && !moves) throw new Error("nothing moves yet: the model needs an animation dial (/* [Animation] */)");
  if (what !== "motion" && !parts) throw new Error("only an assembly() of named parts can be exploded");
  if (!CLIP_SIZES[format]) throw new Error('format is "mp4" or "gif"');
  const [W0, H0, F0] = CLIP_SIZES[format];
  let W = Math.max(160, Math.min(3840, Math.round((width || W0) / 2) * 2)), H = Math.max(120, Math.min(2160, Math.round((height || (width ? (width * H0) / W0 : H0)) / 2) * 2));
  const rate = Math.max(5, Math.min(60, Math.round(fps || F0))), bitrate = Math.round(Math.min(24e6, W * H * rate * 0.055));
  let config = null;
  if (format === "mp4") {
    config = await videoCodec(W, H, rate, bitrate);
    if (!config && W > 1920) { H = Math.round((H * 960) / W) * 2; W = 1920; config = await videoCodec(W, H, rate, bitrate); }
    if (!config) throw new Error("this browser cannot make video files: choose GIF, or use Chrome, Edge or the desktop app");
  }
  const frames = storyboard(what, moves ? motion.dial : null, rate, moves ? motion.turnsToRepeat() : 1);
  const wasExplode = asm.explode;
  motion.home();
  const pieces = mergePieces(THREE, modelGroup, ownerOf);
  // white parts vanish on a white studio: they get a grey one
  let light = 0, area = 0;
  for (const p of pieces) {
    if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
    const s = p.geometry.boundingBox.getSize(new THREE.Vector3()), a = s.x * s.y + s.y * s.z + s.z * s.x, c = [].concat(p.material)[0]?.color;
    area += a; if (c && 0.21 * c.r + 0.72 * c.g + 0.07 * c.b > 0.6) light += a;
  }
  const behind = backdrop || (light > 0.4 * area ? "#77839a" : format === "gif" ? "white" : "studio");
  const meshes = pieces.map((p) => { const m = new THREE.Mesh(p.geometry, p.material); m.userData = p.rep.userData; m.matrixAutoUpdate = false; return m; });
  const pose = (f) => {
    if (parts && asm.explode !== f.explode) asm.setExplode(f.explode);
    if (moves && f.value != null) motion.stand(f.value);
    pieces.forEach((p, i) => { p.rep.updateMatrix(); meshes[i].matrix.copy(p.rep.matrix); meshes[i].matrixWorld.copy(p.rep.matrix); });
  };
  try {
    // the frame has to hold every position it will be in
    const boxes = meshes.map(() => new THREE.Box3()), one = new THREE.Box3();
    for (let i = 0; i < 24; i++) {
      pose(frames[Math.floor((i * frames.length) / 24)]);
      meshes.forEach((m, k) => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); boxes[k].union(one.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
    }
    // turning: every box is as wide as the circle it sweeps
    if (spin) {
      const mid = boxes.reduce((u, b) => u.union(b), new THREE.Box3()).getCenter(new THREE.Vector3());
      for (const b of boxes) {
        const r = Math.hypot(Math.max(Math.abs(b.min.x - mid.x), Math.abs(b.max.x - mid.x)), Math.max(Math.abs(b.min.y - mid.y), Math.abs(b.max.y - mid.y)));
        b.min.x = mid.x - r; b.max.x = mid.x + r; b.min.y = mid.y - r; b.max.y = mid.y + r;
      }
    }
    const spent = { pose: 0, encode: 0, start: performance.now() };
    const chunks = [];
    let encoder = null, broke = null, description = null, gif = null, small = null;
    if (config) {
      encoder = new VideoEncoder({
        output: (c, meta) => { const data = new Uint8Array(c.byteLength); c.copyTo(data); chunks.push({ data, key: c.type === "key" }); if (meta?.decoderConfig?.description) { const d = meta.decoderConfig.description; description = new Uint8Array(d.buffer ? d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) : d); } },
        error: (e) => { broke = e; },
      });
      encoder.configure(config);
    } else gif = gifWriter({ width: W, height: H, delay: Math.round(100 / rate) });
    const read = (canvas) => { small ??= Object.assign(document.createElement("canvas"), { width: W, height: H }).getContext("2d", { willReadFrequently: true }); small.drawImage(canvas, 0, 0); return small.getImageData(0, 0, W, H).data; };
    const early = [];
    await asm.render({ width: W, height: H, preset: "studio", backdrop: behind, layers: false, film: {
      meshes, boxes, count: frames.length, spin: spin ? 360 : 0,
      pose: (i) => { const t = performance.now(); pose(frames[i]); spent.pose += performance.now() - t; },
      async draw(canvas, i) {
        if (stopped()) throw new Error("stopped");
        if (broke) throw broke;
        const t = performance.now();
        if (encoder) {
          const f = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / rate), duration: Math.round(1e6 / rate) });
          encoder.encode(f, { keyFrame: i % (rate * 2) === 0 });
          f.close();
          while (encoder.encodeQueueSize > 6 && !broke) await new Promise((r) => setTimeout(r, 4));
        } else {
          const px = read(canvas);
          if (!early.length) early.push(new Uint8ClampedArray(px)), gif.learn(early);
          gif.add(px);
        }
        spent.encode += performance.now() - t;
        if (i % 5 === 0) { onProgress?.(i + 1, frames.length); await new Promise((r) => setTimeout(r, 0)); }
      },
    } });
    if (encoder) { await encoder.flush(); encoder.close(); if (broke) throw broke; }
    const bytes = encoder ? mp4({ chunks, width: W, height: H, fps: rate, codec: config.codec, description }) : gif.done();
    return { bytes, type: format === "gif" ? "image/gif" : "video/mp4", ext: format, width: W, height: H, fps: rate, frames: frames.length, seconds: +(frames.length / rate).toFixed(2), codec: config?.codec || "gif",
      took: { all: Math.round(performance.now() - spent.start), pose: Math.round(spent.pose), encode: Math.round(spent.encode) } };
  } finally {
    motion.home();
    if (parts) asm.setExplode(wasExplode);
    for (const p of pieces) if (p.own) p.geometry.dispose();
  }
}

// ---------------------------------------------------- one picture, many angles
// What a person does with a model in their hands: turn it round, look under
// it, take it apart. Plain shading and no shadows, so it is quick: this is for
// an assistant (or anyone) checking a shape, not for showing it off.
const ANGLES = [["front right", [1, -1.25, 0.85]], ["back left", [-1, 1.25, 0.85]], ["top", [0, -0.001, 1]], ["from below", [1, -1, -0.9]], ["front", [0, -1, 0]], ["right", [1, 0, 0]]];
export function lookAround({ asm, motion, modelGroup, ownerOf, size = 420, apart = true, moved = true }) {
  const wasExplode = asm.explode;
  motion.home();
  if (asm.active && wasExplode) asm.setExplode(0);
  const pieces = mergePieces(THREE, modelGroup, ownerOf), scene = new THREE.Scene(), mats = [];
  if (!pieces.length) throw new Error("nothing built: set_code or build first");
  scene.background = new THREE.Color(0xf3f5f8);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8f98a8, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  scene.add(sun, sun.target);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x1d2733 });
  mats.push(lineMat);
  const tris = pieces.reduce((n, p) => n + (p.geometry.index?.count || p.geometry.attributes.position.count) / 3, 0);
  const meshes = pieces.map((p) => {
    const src = [].concat(p.material)[0], see = src?.transparent && src.opacity < 1;
    const mat = new THREE.MeshLambertMaterial({ color: src?.color || 0x9fb4d6, vertexColors: !!(src?.vertexColors && p.geometry.attributes.color), transparent: see, opacity: see ? Math.max(0.3, src.opacity) : 1, side: THREE.DoubleSide });
    mats.push(mat);
    const m = new THREE.Mesh(p.geometry, mat);
    m.matrixAutoUpdate = false;
    if (tris < 400000) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry, 25), lineMat); e.userData.own = true; m.add(e); }
    scene.add(m);
    return m;
  });
  const tiles = ANGLES.map(([name, dir]) => ({ name, dir }));
  const far = motion.ready ? (motion.dial.loop ? motion.dial.min + (motion.dial.max - motion.dial.min) / 3 : motion.dial.max) : null;
  if (moved && far != null) tiles.push({ name: `${motion.dial.name} at ${Math.round(far)}`, dir: ANGLES[0][1], value: far });
  if (apart && asm.active) tiles.push({ name: "taken apart", dir: ANGLES[0][1], explode: 1 });
  const cols = tiles.length > 6 ? 4 : 3, rows = Math.ceil(tiles.length / cols), pad = 26;
  const sheet = document.createElement("canvas");
  sheet.width = cols * size; sheet.height = rows * (size + pad);
  const g = sheet.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, sheet.width, sheet.height);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.setSize(size, size, false);
    tiles.forEach((t, i) => {
      if (asm.active && asm.explode !== (t.explode || 0)) asm.setExplode(t.explode || 0);
      if (t.value != null) motion.stand(t.value); else if (motion.posed) motion.home();
      const all = new THREE.Box3();
      pieces.forEach((p, k) => { p.rep.updateMatrix(); meshes[k].matrix.copy(p.rep.matrix); meshes[k].matrixWorldNeedsUpdate = true; if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); all.union(new THREE.Box3().copy(p.geometry.boundingBox).applyMatrix4(p.rep.matrix)); });
      const c = all.getCenter(new THREE.Vector3()), r = all.getSize(new THREE.Vector3()).length() / 2 || 1, d = new THREE.Vector3(...t.dir).normalize();
      const cam = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, r * 6);
      cam.up.set(0, 0, 1); cam.position.copy(c).addScaledVector(d, r * 3); cam.lookAt(c); cam.updateMatrixWorld();
      // fill the tile: the box as this camera sees it
      const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(), seen = new THREE.Box3();
      for (let k = 0; k < 8; k++) seen.expandByPoint(new THREE.Vector3(k & 1 ? all.max.x : all.min.x, k & 2 ? all.max.y : all.min.y, k & 4 ? all.max.z : all.min.z).applyMatrix4(inv));
      const half = Math.max(seen.max.x - seen.min.x, seen.max.y - seen.min.y) * 0.54, mx = (seen.max.x + seen.min.x) / 2, my = (seen.max.y + seen.min.y) / 2;
      Object.assign(cam, { left: mx - half, right: mx + half, top: my + half, bottom: my - half }); cam.updateProjectionMatrix();
      sun.position.copy(cam.position).add(new THREE.Vector3(r, -r * 0.4, r * 1.5)); sun.target.position.copy(c);
      renderer.render(scene, cam);
      const x = (i % cols) * size, y = Math.floor(i / cols) * (size + pad);
      g.drawImage(renderer.domElement, x, y + pad, size, size);
      g.fillStyle = "#17212e"; g.font = "600 15px system-ui, sans-serif"; g.textBaseline = "middle";
      g.fillText(t.name, x + 10, y + pad / 2, size - 20);
      g.strokeStyle = "#c9d1dc"; g.strokeRect(x + 0.5, y + 0.5, size - 1, size + pad - 1);
    });
  } finally {
    motion.home();
    if (asm.active) asm.setExplode(wasExplode);
    for (const m of meshes) for (const e of m.children) e.geometry.dispose();
    for (const p of pieces) if (p.own) p.geometry.dispose();
    for (const m of mats) m.dispose();
    renderer.dispose(); renderer.forceContextLoss();
  }
  return { canvas: sheet, tiles: tiles.map((t) => t.name) };
}

// ------------------------------------------------------------------- the box
// host: { can() -> { motion, explode }, make(opts) -> clip, save(clip), after(clip) }
export function openClipBox(host, what) {
  document.getElementById("clip-box")?.remove();
  const can = host.can(), box = document.createElement("div");
  box.id = "clip-box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "Save a clip");
  const choice = (name, list, on) => list.map(([v, label]) => `<label><input type="radio" name="${name}" value="${v}"${v === on ? " checked" : ""}><span>${label}</span></label>`).join("");
  const kinds = [...(can.motion ? [["motion", "The motion"]] : []), ...(can.explode ? [["explode", "Coming apart"]] : []), ...(can.motion && can.explode ? [["both", "Both"]] : [])];
  box.innerHTML = `<header><strong>Save a clip</strong><button type="button" class="cb-x" aria-label="Close">&times;</button></header>
    <div class="cb-row" role="group" aria-label="What to show">${choice("cb-what", kinds, kinds.some((k) => k[0] === what) ? what : kinds[0]?.[0])}</div>
    <div class="cb-row" role="group" aria-label="File">${choice("cb-file", [["mp4", "Video, 1440p"], ["gif", "GIF, small"]], "mp4")}</div>
    <label class="cb-spin"><input type="checkbox"> <span>Turn the view all the way round</span></label>
    <p class="cb-say" role="status">Taken from the side you are looking at now.</p>
    <div class="cb-go"><button type="button" class="cb-make">Save clip</button></div>`;
  document.body.appendChild(box);
  // above the play bar when it is there, so both can be used
  const near = document.getElementById("motion-bar"), r = near && !near.hidden ? near.getBoundingClientRect() : null;
  if (r) {
    const w = box.offsetWidth;
    Object.assign(box.style, { transform: "none", left: `${Math.max(12, Math.min(innerWidth - w - 12, r.left + (r.width - w) / 2))}px`, bottom: `${Math.min(innerHeight - box.offsetHeight - 8, innerHeight - r.top + 10)}px` });
  }
  const q = (s) => box.querySelector(s), say = q(".cb-say"), go = q(".cb-make");
  let busy = false, stop = false;
  const close = () => { stop = true; box.remove(); };
  q(".cb-x").addEventListener("click", close);
  box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } });
  go.addEventListener("click", async () => {
    if (busy) { stop = true; return; }
    busy = true; stop = false; go.textContent = "Stop";
    for (const i of box.querySelectorAll("input")) i.disabled = true;
    try {
      const clip = await host.make({ what: q("[name=cb-what]:checked").value, format: q("[name=cb-file]:checked").value, spin: q(".cb-spin input").checked,
        stopped: () => stop, onProgress: (n, of) => { say.textContent = `Drawing frame ${n} of ${of}`; } });
      host.save(clip);
      say.textContent = `Saved: ${clip.seconds} seconds, ${clip.width} x ${clip.height}, ${(clip.bytes.length / 1048576).toFixed(1)} MB.`;
    } catch (e) { say.textContent = stop ? "Stopped." : `That didn't work: ${e.message || e}`; }
    busy = false; go.textContent = "Save clip";
    for (const i of box.querySelectorAll("input")) i.disabled = false;
  });
  go.focus();
  return box;
}

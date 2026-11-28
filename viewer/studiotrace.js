// The app's own path-traced product shot, made to come out like the Blender one
// (scripts/blender-render.py). Both read the same studio, viewer/studio.json:
// the soft boxes and their power, the room, the exposure, the finishes. The
// picture is composited the way Blender does it, so the two match:
//   1. the model on a grey floor, path-traced (three-gpu-pathtracer), kept LINEAR
//      (the tracer's raw float result, not its canvas): the floor bounces light
//      up as Cycles' shadow catcher does;
//   2. the floor alone, at fewer samples: dividing 1 by 2 leaves only the
//      shadow the model casts (the catcher);
//   3. the model's outline, antialiased, from a plain raster pass;
//   then: backdrop x shadow behind, the model over it, through the same plain
//   view as Blender (linear x 2^exposure, then sRGB: no filmic curve).
import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";

let studioP = null;
export function loadStudio() {
  studioP ??= fetch(new URL("./studio.json", import.meta.url)).then((r) => r.json());
  return studioP;
}

// the studio's soft boxes round the subject, at the same radiance as Blender's area lights
export function studioLights(studio, box, camPos) {
  const g = new THREE.Group();
  const c = box.getCenter(new THREE.Vector3()), size = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
  const toCam = new THREE.Vector3().subVectors(camPos, c).setZ(0).normalize();
  if (toCam.lengthSq() < 0.5) toCam.set(0, -1, 0);
  const side = new THREE.Vector3(-toCam.y, toCam.x, 0);
  const k = studio.radianceScale ?? 1;
  for (const L of studio.lights) {
    // Blender: P = energy x 0.06 x (size/0.6)^2 W over w x h x size^2 m^2: radiance P / (pi A), the size cancels out
    const radiance = (L.energy * 0.06) / (0.36 * L.w * L.h * Math.PI) * k;
    const l = new THREE.RectAreaLight(0xffffff, radiance, L.w * size, L.h * size);
    l.position.copy(c).addScaledVector(toCam, L.toCam * size).addScaledVector(side, L.side * size);
    l.position.z += L.up * size;
    // up is Z here: aimed with three's default Y-up, a wide card turned on its end (tall and narrow), reached down
    // into every chrome part's view and lit the bevels from the wrong shape
    l.up.set(0, 0, 1);
    l.lookAt(c);
    l.name = L.name;
    g.add(l);
  }
  return g;
}

// the room: a float equirect, dark below and light above on the up direction, as Blender's world ramp. Built Y-up
// (the tracer's convention) and turned to the model's Z-up by scene.environmentRotation.
export function studioRoom(studio) {
  const W = studio.world || {}, s = W.strength ?? 0.3, lo = W.below || [0.02, 0.02, 0.022], hi = W.above || [0.8, 0.81, 0.83];
  const a = W.from ?? 0.42, b = W.to ?? 0.62, w = 64, h = 256, data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const up = Math.cos((1 - (j + 0.5) / h) * Math.PI);           // -1 straight down .. 1 straight up
    const t = Math.min(1, Math.max(0, (up - a) / (b - a)));
    for (let i = 0; i < w; i++) for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = s * (lo[k] + (hi[k] - lo[k]) * t);
    for (let i = 0; i < w; i++) data[(j * w + i) * 4 + 3] = 1;
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// a part's material as Blender makes it from its finish (keeping the surface texture maps the window gave it)
export function studioMaterial(studio, src, finish, partColor) {
  const f = studio.finish?.[finish] || { roughness: 0.5 };
  const m = new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide });   // Blender draws both sides: the inside of a basket is a wall, not a window
  let col = f.color ? new THREE.Color().setRGB(f.color[0], f.color[1], f.color[2]) : (partColor != null && partColor !== "" ? new THREE.Color(partColor) : src.color.clone());
  if (f.clear && Math.max(col.r, col.g, col.b) < 0.2) col = new THREE.Color().setRGB(...[col.r, col.g, col.b].map((v) => 0.25 + 0.75 * Math.sqrt(v)));
  m.color = col;
  m.metalness = f.metallic ?? 0;
  m.roughness = f.roughness ?? 0.5;
  if (f.specular != null) m.specularIntensity = Math.min(1, f.specular / 0.5);
  if (f.coat) { m.clearcoat = f.coat; m.clearcoatRoughness = f.coat_roughness ?? 0.05; }
  if (f.sheen) { m.sheen = f.sheen; m.sheenColor = new THREE.Color(1, 1, 1); }
  if (f.transmission) { m.transmission = f.transmission; m.ior = f.ior ?? 1.45; m.thickness = 2; m.transparent = true; }
  if (f.emission) { m.emissive = col.clone(); m.emissiveIntensity = f.emission; }
  // the finish's texture: the same maps as the window and the quick render
  // (not under a clear coat: there the bump only sprinkles glints of the soft boxes over the paint, which Blender's
  // fine coat does not)
  if (src.normalMap && !f.coat) { m.normalMap = src.normalMap; m.normalScale = src.normalScale.clone(); }
  if (src.roughnessMap) { m.roughnessMap = src.roughnessMap; m.roughness = Math.min(1, m.roughness / 0.8); }
  if (src.map?.userData?.surfaceKind) m.map = src.map;
  // an assembly decal (a part's picture) is the whole colour of that face, as in the window and Cycles: keep the
  // picture and let it show at its own colours, not tinted by the part's colour
  if (src.userData?.decal && src.map) { m.map = src.map; m.color = new THREE.Color(1, 1, 1); }
  return m;
}

const oetf = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

async function readLinear(renderer, target, w, h) {
  const isHalf = target.texture.type === THREE.HalfFloatType;
  const buf = isHalf ? new Uint16Array(w * h * 4) : new Float32Array(w * h * 4);
  renderer.readRenderTargetPixels(target, 0, 0, w, h, buf);
  if (!isHalf) return buf;
  const out = new Float32Array(buf.length), f = THREE.DataUtils.fromHalfFloat;
  for (let i = 0; i < buf.length; i++) out[i] = f(buf[i]);
  return out;
}

// shot: a scene holding the model's meshes (their userData: finish, color); cam: the camera.
// backdropRGB(x, y) -> [r, g, b] 0..255 for the sweep behind. Returns a canvas.
export async function traceShot({ lib, renderer, shot, cam, width, height, samples = 256, box, floorZ, backdrop, onProgress, debug = {} }) {
  const studio = await loadStudio();
  const made = [], madeGeo = [], swapped = [];
  const meshes = shot.children.filter((o) => o.isMesh);
  // normals as Blender makes them: smooth, but split where faces meet at more than 35 deg. A CAD mesh shares a
  // normal across an edge, which tilts a whole flat face toward its neighbour: a flat chrome cap then mirrors the
  // reflector card above the camera instead of the dark room, and a painted face picks up a milky glare
  // Each part's placement is baked into its own copy of the geometry (and the mesh left at the origin): the tracer
  // moved the points of a turned part but not its normals, so a chrome cap facing the camera faced the card above it
  if (debug.bake !== false) for (const o of meshes) {
    let g;
    try {
      g = o.geometry.clone().applyMatrix4(o.matrix);
      if (debug.crease !== false) { const c2 = toCreasedNormals(g, (debug.creaseDeg ?? 35) * Math.PI / 180); g.dispose(); g = c2; }
    } catch { continue; }
    madeGeo.push(g);
    swapped.push([o, o.geometry, o.matrix.clone()]);
    o.geometry = g; o.matrix.identity(); o.matrixWorld.identity();
  }
  for (const o of meshes) {
    const m = studioMaterial(studio, o.material, o.userData.finish || "matte", o.userData.color);
    made.push(m); o.material = m;
  }
  const lights = studioLights(studio, box, cam.position);
  // debug: { envRot: 1|-1, env: 0..n (scale), floor: false, lights: [names kept], raw: true (no composite) }
  if (Array.isArray(debug.lights)) for (const l of [...lights.children]) if (!debug.lights.includes(l.name)) lights.remove(l);
  shot.add(lights);
  const room = studioRoom(studio);
  shot.environment = room; shot.environmentIntensity = debug.env ?? 1;
  shot.environmentRotation = new THREE.Euler((debug.envRot ?? 1) * Math.PI / 2, 0, 0);   // the room's up (Y) onto the model's up (Z): the tracer looks up R^-1 d
  shot.background = new THREE.Color(0, 0, 0);
  // the floor: Cycles' shadow catcher is a grey 0.8 surface for the light it bounces
  const r = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
  const floorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.8, 0.8, 0.8), roughness: 1 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(r * 200, r * 200), floorMat);
  floor.position.set(box.getCenter(new THREE.Vector3()).x, box.getCenter(new THREE.Vector3()).y, floorZ - 0.02);
  shot.add(floor);
  if (debug.floor === false) floor.visible = false;
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.LinearToneMapping;
  renderer.toneMappingExposure = Math.pow(2, studio.exposure ?? -2.6);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pt = new lib.WebGLPathTracer(renderer);
  const t0 = performance.now();
  try {
    pt.tiles.set(2, 2); pt.bounces = 12; pt.filterGlossyFactor = 0.5;
    pt.dynamicLowRes = false; pt.minSamples = 0; pt.renderDelay = 0; pt.fadeDuration = 0;
    const run = async (n, phase) => {
      while (pt.samples < n) {
        pt.renderSample();
        if (Math.floor(pt.samples) % 4 === 0) { onProgress?.(phase, Math.floor(pt.samples), n); await new Promise((res) => setTimeout(res, 0)); }
        if (performance.now() - t0 > 9 * 60 * 1000) break;
      }
    };
    // 1. the model on the floor
    const want = Math.max(16, Math.min(4000, Number(samples) || 256));
    pt.setScene(shot, cam);
    await run(want, "model");
    const done = Math.floor(pt.samples);
    const A = await readLinear(renderer, pt.target, width, height), S = A;
    if (debug.raw) {
      const out = document.createElement("canvas"); out.width = width; out.height = height;
      const g = out.getContext("2d"), img = g.createImageData(width, height), ex = Math.pow(2, studio.exposure ?? -2.6);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = ((height - 1 - y) * width + x) * 4, o = (y * width + x) * 4; for (let k = 0; k < 3; k++) img.data[o + k] = 255 * oetf(Math.min(1, Math.max(0, A[i + k] * ex))); img.data[o + 3] = 255; }
      g.putImageData(img, 0, 0);
      return { canvas: out, samples: done, seconds: Math.round((performance.now() - t0) / 1000) };
    }
    // 2. the floor alone (smooth, so fewer samples)
    for (const o of meshes) o.visible = false;
    pt.setScene(shot, cam);
    await run(Math.max(32, want / 3), "floor");
    const B = await readLinear(renderer, pt.target, width, height);
    for (const o of meshes) o.visible = true;
    // 3. the model's outline, antialiased
    const maskScene = new THREE.Scene();
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const o of meshes) { const k = new THREE.Mesh(o.geometry, white); k.matrixAutoUpdate = false; k.matrix.copy(o.matrix); k.matrixWorld.copy(o.matrixWorld); maskScene.add(k); }
    const maskRT = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(maskRT);
    renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.render(maskScene, cam);
    const M = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(maskRT, 0, 0, width, height, M);
    renderer.setRenderTarget(null);
    maskRT.dispose(); white.dispose();
    // composite (the render targets are bottom-up)
    const ex = Math.pow(2, studio.exposure ?? -2.6);
    const lum = (P, i) => 0.2126 * P[i] + 0.7152 * P[i + 1] + 0.0722 * P[i + 2];
    // the shadow, lightly smoothed (it is the noisiest thing in the picture and has no detail)
    const ratio = new Float32Array(width * height);
    // the shadow ratio, smoothed BEFORE it is judged (two noisy passes divided make a speckle everywhere), off the
    // model's own pixels; what is left within the noise is no shadow
    for (let p = 0; p < width * height; p++) { const b = lum(B, p * 4); ratio[p] = b > 1e-6 ? Math.min(1.2, lum(S, p * 4) / b) : 1; }
    const blur = (src, horiz, R) => {
      const dst = new Float32Array(src.length);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        let s2 = 0, n = 0;
        for (let d = -R; d <= R; d++) {
          const xx = horiz ? x + d : x, yy = horiz ? y : y + d;
          if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
          const q = yy * width + xx; if (M[q * 4] > 8) continue;
          s2 += src[q]; n++;
        }
        dst[y * width + x] = n ? s2 / n : src[y * width + x];
      }
      return dst;
    };
    const sm = blur(blur(ratio, true, 4), false, 4);
    // the shadow lives near the model: it fades out over a quarter of the picture beyond the model's outline, where
    // the floor runs to the horizon and two noisy passes divided leave only a dotted line
    let x0 = width, x1 = -1, y0 = height, y1 = -1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (M[(y * width + x) * 4] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const reach = 0.25 * height, gain = studio.shadowGain ?? 1;
    for (let p = 0; p < sm.length; p++) {
      const x = p % width, y = (p / width) | 0;
      const dx = Math.max(0, x0 - x, x - x1), dy = Math.max(0, y0 - y, y - y1), fade = Math.max(0, 1 - Math.hypot(dx, dy) / reach);
      const thr = 0.012 + 0.05 * (1 - fade);     // farther out, more of a small difference is noise
      const shade = Math.max(0, Math.min(1, ((1 - sm[p]) - thr) / (1 - thr) * gain)) * fade;
      sm[p] = 1 - shade;
    }
    const out = document.createElement("canvas");
    out.width = width; out.height = height;
    const g = out.getContext("2d");
    const img = g.createImageData(width, height), D = img.data;
    for (let y = 0; y < height; y++) {
      const sy = height - 1 - y;
      for (let x = 0; x < width; x++) {
        const p = sy * width + x, i = p * 4, o = (y * width + x) * 4;
        const a = M[i] / 255, bd = backdrop(x, y), sh = sm[p];
        for (let k = 0; k < 3; k++) {
          const model = 255 * oetf(Math.min(1, Math.max(0, A[i + k] * ex)));
          D[o + k] = model * a + bd[k] * sh * (1 - a);
        }
        D[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return { canvas: out, samples: done, seconds: Math.round((performance.now() - t0) / 1000) };
  } finally {
    pt.dispose?.();
    shot.remove(lights, floor);
    floor.geometry.dispose(); floorMat.dispose(); room.dispose();
    for (const m of made) m.dispose();
    for (const [o, g, mx] of swapped) { o.geometry = g; o.matrix.copy(mx); o.matrixWorld.copy(mx); }
    for (const g of madeGeo) g.dispose();
  }
}

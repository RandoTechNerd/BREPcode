// Instant preview on the GPU: ray-marches the shape program src/sdfgl.js
// writes, inside the model's bounding box, and writes real depth so the grid,
// the floor and the measuring tools still sort against it.
//
//   const pv = createSdfPreview({ THREE, scene, camera, renderer, modelGroup, hideGroups, wake });
//   pv.show(shapeToSdf(shape))   -> true when it is on screen
//   pv.hide()
//   pv.warm()                    compile the one shader now, off the first drag
//
// ONE shader for every model: it interprets the program from a float texture,
// so nothing compiles per model or per structure. A slider tick is one
// texture upload.

import { SDF_VM } from "../src/sdfgl.js";

const VERT = /* glsl */ `
out vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float;
precision highp int;
in vec3 vWorld;
out vec4 outColor;
uniform mat4 uInvModel, uModel, uVP;
uniform vec3 uLo, uHi, uColor, uCamDir;
uniform float uOrtho;
${SDF_VM}
void main(){
  vec3 pw = (uInvModel * vec4(vWorld, 1.)).xyz;
  vec3 rd, ro;
  if (uOrtho > .5) { rd = normalize((uInvModel * vec4(uCamDir, 0.)).xyz); ro = pw - rd * 1e4; }
  else { ro = (uInvModel * vec4(cameraPosition, 1.)).xyz; rd = normalize(pw - ro); }
  vec3 inv = 1. / rd;
  vec3 a = (uLo - ro) * inv, b = (uHi - ro) * inv;
  vec3 mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.)), t1 = min(min(mx.x, mx.y), mx.z);
  if (t1 <= t0) discard;
  float size = length(uHi - uLo), t = t0;
  // ONE loop calls sdf(): the march, then four normal taps, then three
  // contact-shadow taps. Every call site inlines the whole interpreter, and
  // the Windows shader compiler (ANGLE -> HLSL) took 12-18 s over three.
  float h = max(size * 1e-4, .005);
  int phase = 0, k = 0;
  vec3 p = ro, n = vec3(0.);
  float ao = 0.;
  for (int i = 0; i < 240; i++) {
    vec3 e = k == 0 ? vec3(1, -1, -1) : k == 1 ? vec3(-1, -1, 1) : k == 2 ? vec3(-1, 1, -1) : vec3(1, 1, 1);
    float s = size * .012 * float(k + 1);
    vec3 q = phase == 0 ? ro + rd * t : phase == 1 ? p + e * h : p + n * s;
    float d = sdf(q);
    if (phase == 0) {
      if (d < max(size * 2e-5, 2e-4 * (t - t0 + size * .05))) { p = q; phase = 1; continue; }
      t += d * .95;
      if (t > t1) break;
    } else if (phase == 1) {
      n += e * d;
      if (++k == 4) { n = normalize(n); phase = 2; k = 0; }
    } else {
      ao += (s - d) / s;
      if (++k == 3) { phase = 3; break; }
    }
  }
  if (phase == 0) discard;
  if (phase < 2) n = normalize(n + vec3(0., 0., 1e-6));
  ao = clamp(1. - ao * .15, .55, 1.);
  vec3 nw = normalize((uModel * vec4(n, 0.)).xyz);
  vec3 v = normalize(-(uModel * vec4(rd, 0.)).xyz);
  if (dot(nw, v) < 0.) nw = -nw;
  vec3 key = normalize(vec3(.4, -.6, .8)), fill = normalize(vec3(-.6, .3, .4));
  float dif = max(dot(nw, key), 0.) * .75 + max(dot(nw, fill), 0.) * .25;
  float hemi = .5 + .5 * nw.z;
  float spec = pow(max(dot(reflect(-key, nw), v), 0.), 32.) * .18;
  vec3 col = uColor * (.28 * hemi + .8 * dif) * ao + spec;
  outColor = vec4(pow(col, vec3(1. / 2.2)), 1.);
  vec4 clip = uVP * uModel * vec4(p, 1.);
  gl_FragDepth = clamp(clip.z / clip.w * .5 + .5, 0., 1.);
}`;

export function createSdfPreview({ THREE, scene, camera, renderer, modelGroup, hideGroups = () => [], wake = () => {}, lowRes = true }) {
  const W = 1024;
  let tex = null, texRows = 0;
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    uniforms: {
      uData: { value: null },
      uCount: { value: 0 },
      uInvModel: { value: new THREE.Matrix4() },
      uModel: { value: new THREE.Matrix4() },
      uVP: { value: new THREE.Matrix4() },
      uLo: { value: new THREE.Vector3() },
      uHi: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color(0.62, 0.66, 0.72) },
      uCamDir: { value: new THREE.Vector3() },
      uOrtho: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.BackSide,          // the camera may be inside the box
  });
  const u = material.uniforms;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const holder = new THREE.Group();    // follows modelGroup's placement
  holder.matrixAutoUpdate = false;
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.name = "sdf-preview";
  holder.add(mesh);
  holder.visible = false;
  scene.add(holder);

  // what the preview stands in for: the model and everything drawn off it (CAD
  // edges, selection, dimensions), hidden while it shows and handed back as found
  const hidden = new Set();
  const covered = () => [modelGroup, ...hideGroups()].filter(Boolean);
  const cover = () => { for (const g of covered()) if (g.visible) { g.visible = false; hidden.add(g); } };

  mesh.onBeforeRender = (r, s, cam) => {
    // a build already in flight may land mid-drag and show the old model again
    if (covered().some((g) => g.visible)) { cover(); wake(50); }
    holder.matrix.copy(modelGroup.matrixWorld);
    holder.matrixWorld.copy(modelGroup.matrixWorld);
    mesh.updateMatrixWorld(true);
    u.uModel.value.copy(modelGroup.matrixWorld);
    u.uInvModel.value.copy(modelGroup.matrixWorld).invert();
    u.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    u.uOrtho.value = cam.isOrthographicCamera ? 1 : 0;
    cam.getWorldDirection(u.uCamDir.value);
  };

  function upload(data) {
    const rows = Math.max(1, Math.ceil(data.length / W));
    if (!tex || rows > texRows) {
      tex?.dispose();
      texRows = Math.max(rows, texRows * 2 || 1);
      tex = new THREE.DataTexture(new Float32Array(W * texRows), W, texRows, THREE.RedFormat, THREE.FloatType);
      tex.minFilter = tex.magFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      u.uData.value = tex;
    }
    tex.image.data.set(data);
    tex.needsUpdate = true;
  }

  // the colour of whatever is on screen now, so the swap is not a flash
  function modelColor() {
    let c = null;
    modelGroup.traverse((o) => { if (!c && o.isMesh && o.visible && o.material?.color) c = o.material.color; });
    return c;
  }

  let warmed = null, warmMs = null, savedRatio = null;
  return {
    get active() { return holder.visible; },
    get warmMs() { return warmMs; },
    show(r) {
      if (!r?.ok) { this.hide(); return false; }
      upload(r.data);
      u.uCount.value = r.count;
      const [lo, hi] = r.bounds;
      u.uLo.value.set(...lo);
      u.uHi.value.set(...hi);
      if (!holder.visible) { const c = modelColor(); if (c) u.uColor.value.copy(c); }
      mesh.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      mesh.scale.set(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      if (!holder.visible && lowRes && renderer && renderer.getPixelRatio() > 1) {
        // a ray-march costs per pixel: while it stands in, draw at 1x (a sharp
        // exact model replaces it on release)
        savedRatio = renderer.getPixelRatio();
        renderer.setPixelRatio(1);
      }
      holder.visible = true;
      cover();
      wake(300);
      return true;
    },
    hide() {
      if (!holder.visible) return;
      holder.visible = false;
      for (const g of hidden) g.visible = true;
      hidden.clear();
      if (savedRatio != null) { renderer.setPixelRatio(savedRatio); savedRatio = null; }
      wake(200);
    },
    // The one compile, off the drag: a ray-marcher's first compile costs a
    // second or more on Windows (ANGLE -> HLSL). Async where the GPU can.
    warm() {
      if (warmed || !renderer) return warmed;
      if (!tex) upload(new Float32Array(4));
      // compiled against the REAL scene: its lights and shadows are part of the
      // program's key, and a probe compiled without them is a different program
      const tmp = new THREE.Group();
      const probe = new THREE.Mesh(geo, material);
      probe.frustumCulled = false;
      tmp.add(probe);
      const t0 = performance.now();
      warmed = Promise.resolve(renderer.compileAsync ? renderer.compileAsync(tmp, camera, scene) : renderer.compile(tmp, camera, scene))
        .then(() => { warmMs = performance.now() - t0; }).catch(() => {});
      return warmed;
    },
  };
}

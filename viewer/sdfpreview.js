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
//
// It should read as the model, not as a stand-in: the shader is three's OWN
// MeshPhysicalMaterial (the one the app's solids use, same colour, roughness
// and metalness), with the ray-march patched in where the surface position and
// normal come from, so the scene's lights, tone mapping and colour space light
// it exactly as they light a built part. CAD-style edge lines are drawn where
// the surface folds sharply and along the silhouette.

import { SDF_VM } from "../src/sdfgl.js";

// The march, run first thing in main(). One loop calls sdf(): the march, four
// normal taps, four line taps a pixel out (an edge where the surface folds, or
// where a tap lands on another face of the same piece), two contact-shadow
// taps. The lines cost no taps of their own. Every call site inlines the whole interpreter, and the
// Windows shader compiler (ANGLE -> HLSL) took 12-18 s over three of them.
// how far out the line taps reach, in pixels: the line is about twice this wide
const LINE_REACH = 0.5;
const MARCH = /* glsl */ `
varying vec3 vSdfWorld;
uniform mat4 uInvModel, uModel, uVP;
uniform vec3 uLo, uHi, uCamDir;
uniform float uOrtho, uPix, uEdges;
uniform vec3 uPalette[16];
${SDF_VM}
vec3 sdfVP; vec3 sdfN; float sdfAO; float sdfLine; float sdfDepth; int sdfHitSlot = 0;
bool sdfMarch(){
  vec3 pw = (uInvModel * vec4(vSdfWorld, 1.)).xyz;
  vec3 rd, ro;
  if (uOrtho > .5) { rd = normalize((uInvModel * vec4(uCamDir, 0.)).xyz); ro = pw - rd * 1e4; }
  else { ro = (uInvModel * vec4(cameraPosition, 1.)).xyz; rd = normalize(pw - ro); }
  vec3 inv = 1. / rd;
  vec3 a = (uLo - ro) * inv, b = (uHi - ro) * inv;
  vec3 mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.)), t1 = min(min(mx.x, mx.y), mx.z);
  if (t1 <= t0) return false;
  float size = length(uHi - uLo), t = t0;
  float h = max(size * 1e-4, .003);
  int phase = 0, k = 0;
  vec3 p = ro, n = vec3(0.), nw = vec3(0.);
  float ao = 0., wide = 0., near = 1e9, tNear = t0, bend = 0., dHit = 0., lo = 1e9, graze = 1e9, seam = 0.;
  int fHit = 0, nearSlot = 0;
  sdfLine = 0.;
  for (int i = 0; i < 260; i++) {
    vec3 e = k == 0 ? vec3(1, -1, -1) : k == 1 ? vec3(-1, -1, 1) : k == 2 ? vec3(-1, 1, -1) : vec3(1, 1, 1);
    float s = size * .012 * float(k + 1);
    vec3 q = phase == 0 ? ro + rd * t : phase == 1 ? p + e * h : phase == 2 ? p + e * wide : p + n * s;
    float d = sdf(q);
    if (phase == 0) {
      // the pixel's own footprint at this distance: the silhouette line's width
      float px = uPix * (uOrtho > .5 ? 1. : t);
      float r = d / px;
      if (r < near) { near = r; tNear = t; nearSlot = sdfSlot; }
      // a ray that came within a pixel of one surface, left it and went on to
      // hit another: the outline of the nearer part, drawn over the farther
      if (r < lo) lo = r; else if (r > 2.5) { graze = min(graze, lo); lo = 1e9; }
      if (d < max(size * 2e-5, px * .3)) { p = q; dHit = d; sdfHitSlot = sdfSlot; fHit = sdfFeat; phase = 1; wide = px * ${LINE_REACH.toFixed(2)}; continue; }
      t += d * .95;
      if (t > t1) break;
    } else if (phase == 1) {
      n += e * d;
      if (++k == 4) { n = normalize(n); phase = 2; k = 0; }
    } else if (phase == 2) {
      // around a flat or gently curved surface the four taps average to zero;
      // within a tap's reach of a fold they do not (convex or concave alike)
      nw += e * d; bend += d;
      // a tap that lands on another face of the same piece: an edge runs
      // between, sharp or not (the seam where a rounding meets a flat)
      if (sdfFeat != fHit && (sdfFeat >> 14) == (fHit >> 14)) seam += .6;
      if (++k == 4) { nw = normalize(nw); phase = 3; k = 0; }
    } else {
      ao += (s - d) / s;
      if (++k == 2) { phase = 4; break; }
    }
  }
  if (phase == 0) {
    // a miss that passed within a pixel or so of the surface: the silhouette
    // (kept nearly solid to its rim: a faded pixel here would show the part's
    // lit colour, a bright fringe outside the line, not the background)
    if (uEdges < .5 || near > 1.25) return false;
    sdfLine = 1. - .25 * smoothstep(.65, 1.25, near);
    p = ro + rd * tNear;
    n = -rd;
    sdfHitSlot = nearSlot;
  } else {
    if (phase < 2) n = normalize(n + vec3(0., 0., 1e-6));
    if (phase >= 3 && uEdges > .5) sdfLine = max(smoothstep(.1, .2, abs(bend - 4. * dHit) / (4. * wide)), smoothstep(.06, .14, 1. - dot(n, nw)));
    if (uEdges > .5) sdfLine = max(max(sdfLine, min(seam, 1.)), 1. - smoothstep(.55, 1.15, graze));
  }
  sdfAO = clamp(1. - ao * .22, .55, 1.);
  vec4 vp = viewMatrix * uModel * vec4(p, 1.);
  sdfVP = -vp.xyz;                                       // as three's vViewPosition
  sdfN = normalize((viewMatrix * uModel * vec4(n, 0.)).xyz);
  if (dot(sdfN, normalize(sdfVP)) < 0.) sdfN = -sdfN;   // face the camera
  vec4 clip = uVP * uModel * vec4(p, 1.);
  sdfDepth = clamp(clip.z / clip.w * .5 + .5, 0., 1.);
  return true;
}
`;

export function createSdfPreview({ THREE, scene, camera, renderer, modelGroup, hideGroups = () => [], wake = () => {}, lowRes = true, edges = true }) {
  const W = 1024;
  let tex = null, texRows = 0;
  let savedRatio = null;
  let needLow = false;
  const u = {
    uData: { value: null },
    uCount: { value: 0 },
    uInvModel: { value: new THREE.Matrix4() },
    uModel: { value: new THREE.Matrix4() },
    uVP: { value: new THREE.Matrix4() },
    uLo: { value: new THREE.Vector3() },
    uHi: { value: new THREE.Vector3() },
    uCamDir: { value: new THREE.Vector3() },
    uOrtho: { value: 0 },
    uPix: { value: 0.001 },
    uPalette: { value: Array.from({ length: 16 }, () => new THREE.Color()) },
    uEdges: { value: edges ? 1 : 0 },
  };
  // the app's solid material (makeSolidMat); colour and finish copied on show
  const material = new THREE.MeshPhysicalMaterial({ color: 0x9fa8b8, metalness: 0.1, roughness: 0.55, side: THREE.BackSide });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("void main() {", "varying vec3 vSdfWorld;\nvoid main() {")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n\tvSdfWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", `${MARCH}\nvoid main() {\n\tif ( !sdfMarch() ) discard;`)
      // each piece in its own colorize() colour; slot 0 is the model's own
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( sdfHitSlot > 0 ? uPalette[ sdfHitSlot ] : diffuse, opacity );")
      .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0;\n\tvec3 normal = sdfN;\n\tvec3 nonPerturbedNormal = normal;")
      .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.split("vViewPosition").join("sdfVP"))
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n\treflectedLight.indirectDiffuse *= sdfAO;\n\treflectedLight.directDiffuse *= mix( 1.0, sdfAO, 0.5 );")
      .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n\tgl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.02 ), sdfLine );\n\tgl_FragDepth = sdfDepth;");
  };
  material.customProgramCacheKey = () => "brep-sdf-preview-6";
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

  const buf = new THREE.Vector2();
  let lastFrame = 0, frameMs = 16;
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
    // world size of one CSS pixel, at distance 1 (perspective) or anywhere
    // (ortho): edge lines are sized in screen pixels like the app's own, so
    // they stay thin and crisp on a high-DPI screen
    r.getDrawingBufferSize(buf);
    const cssH = Math.max(1, buf.y / r.getPixelRatio());
    u.uPix.value = cam.isOrthographicCamera
      ? (cam.top - cam.bottom) / cam.zoom / cssH
      : (2 * Math.tan((cam.fov * Math.PI) / 360)) / (cam.zoom || 1) / cssH;
    // full resolution while the GPU keeps up; 1x only if frames get slow, and
    // remembered, so a later drag starts at 1x instead of resizing mid-drag
    const now = performance.now();
    if (lastFrame && now - lastFrame < 500) frameMs = frameMs * 0.8 + (now - lastFrame) * 0.2;
    lastFrame = now;
    if (lowRes && savedRatio == null && frameMs > 60 && r.getPixelRatio() > 1) {
      savedRatio = r.getPixelRatio();
      needLow = true;
      setTimeout(() => { if (holder.visible && savedRatio != null) { r.setPixelRatio(1); wake(100); } }, 0);   // not mid-frame
    }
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

  // the finish of whatever is on screen now, so the swap is not a flash
  function copyFinish() {
    let src = null;
    modelGroup.traverse((o) => { if (!src && o.isMesh && o.visible && o.material?.color && !Array.isArray(o.material)) src = o.material; });
    if (!src) return;
    material.color.copy(src.color);
    if (src.roughness != null) material.roughness = src.roughness;
    if (src.metalness != null) material.metalness = src.metalness;
    if (src.envMapIntensity != null) material.envMapIntensity = src.envMapIntensity;
  }

  let warmed = null, warmMs = null;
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
      if (!holder.visible) copyFinish();
      mesh.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      mesh.scale.set(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
      if (!holder.visible) {
        lastFrame = 0; frameMs = 16;
        if (needLow && lowRes && renderer && renderer.getPixelRatio() > 1) { savedRatio = renderer.getPixelRatio(); renderer.setPixelRatio(1); }
      }
      // the palette: slot 0 stays the material's own colour
      (r.palette || []).forEach((c, i) => { try { u.uPalette.value[i + 1].set(c); } catch { /* an odd colour name keeps the default */ } });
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
    // The one compile, off the drag. Compiled against the REAL scene: its
    // lights and shadows are part of the program's key, and a probe compiled
    // without them would be a different program.
    warm() {
      if (warmed || !renderer) return warmed;
      if (!tex) upload(new Float32Array(4));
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

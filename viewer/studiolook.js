// Studio: most of what Real light gives, for a small part of the GPU.
//
// Real light path-traces every pixel for a minute. Most of what makes its picture
// read as a photo is three things, and each can be had far more cheaply:
//   a soft shadow under the model, from a big light: BAKED once per build here
//     (64 shadow passes from points spread over a soft box and the sky, averaged
//     into one texture under the model, well under a second), then free;
//   the darkening where parts meet and in corners (ambient occlusion): screen-space
//     GTAO, worked out only on frames the window draws anyway;
//   the studio reflected in every part, not only in metal: the softbox room as the
//     scene's environment.
// The window still draws only when something changes, so standing still costs
// nothing, and orbiting costs about two normal frames per frame.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const BAKE_N = 64;
// how long the model must be still (and no build running) before a new shadow is baked
const BAKE_SETTLE_MS = 500;

// The solid parts as ONE mesh, placement baked in: positions (and normals for
// the occlusion pass). Every face of a model is its own mesh in the window, so
// a bake pass drew 2,565 meshes on PrintMotor, 64 times, for every part that
// streamed in; this is one draw a pass.
function mergeSolids(list, withNormals) {
  let n = 0;
  for (const { o, clear } of list) if (!clear) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = withNormals ? new Float32Array(n * 3) : null;
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let k = 0;
  for (const { o, clear } of list) {
    if (clear) continue;
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index, m = o.matrixWorld;
    if (withNormals) nm.getNormalMatrix(m);
    const cnt = I ? I.count : P.count;
    for (let i = 0; i < cnt; i++, k++) {
      const j = I ? I.getX(i) : i;
      v.fromBufferAttribute(P, j).applyMatrix4(m);
      pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
      if (withNormals) {
        if (N) v.fromBufferAttribute(N, j).applyMatrix3(nm).normalize(); else v.set(0, 0, 1);
        nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z;
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  if (withNormals) out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}
// where the parts are: changes when one moves (explode), shows or hides
function placementKey(list) {
  let a = 0, b = 0;
  for (const { o } of list) { const e = o.matrixWorld.elements; a += e[12] * 3 + e[13] * 5 + e[14] * 7; b += e[0] + e[5] * 2 + e[10] * 3 + e[1] * 5; }
  return list.length + "|" + a.toFixed(3) + "|" + b.toFixed(4);
}

export function createStudioLook({ renderer, scene, camera, modelGroup, getEnv, isBusy = () => false }) {
  let on = false, composer = null, gtao = null, signature = "", status = "off";
  let shadowRT = null, shadowFloor = null, aoScene = null, proxies = [], box = null, bakeMs = 0;
  let envBefore = null, envIntBefore = 1;
  let seenFp = "", fpSince = 0, baked = "", aoKey = "", aoMesh = null, lastAo = 0;
  // The occlusion's own camera: the window's, but with its depth range drawn in tight round the model. The
  // window's runs from a tenth of a millimetre to a hundred metres, which leaves the depth buffer nothing to
  // tell a corner from a face with, and the AO came out blank.
  const aoCam = camera.clone();
  function syncAoCam() {
    aoCam.copy(camera);
    if (box && !box.isEmpty()) {
      const sph = box.getBoundingSphere(new THREE.Sphere());
      const r = sph.radius * 1.6, d = camera.position.distanceTo(sph.center);
      aoCam.near = Math.max(d - r, r * 0.005);
      aoCam.far = d + r;
      aoCam.updateProjectionMatrix();
    }
    aoCam.updateMatrixWorld(true);
  }

  const solidMeshes = () => {
    const out = [];
    modelGroup.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false) return;
      // see-through parts cast a lighter shadow and take no occlusion (a tank of glass is not a wall)
      out.push({ o, clear: (m.transmission || 0) > 0.4 || (m.transparent && (m.opacity ?? 1) < 0.85) });
    });
    // a model that is ALL see-through (a clear spool on every part) still
    // stands on a shadow and shades where parts meet; leaving every part out
    // baked nothing, and Studio was Fast washed out
    if (out.length && out.every((x) => x.clear)) for (const x of out) x.clear = false;
    return out;
  };
  const fingerprint = () => {
    let n = 0, s = 0;
    modelGroup.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { n++; s += (o.geometry.id * 31 + (o.material?.id || 0)) % 1000003; } });
    return n + ":" + s;
  };

  // ---- the baked soft shadow
  function bake(list) {
    const t0 = performance.now();
    box = new THREE.Box3();
    for (const { o } of list) box.expandByObject(o);
    if (box.isEmpty()) return false;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const R = Math.max(size.length() / 2, 5), floorZ = box.min.z - 0.05;
    const half = R * 1.6;
    const bs = new THREE.Scene();
    const caster = new THREE.MeshBasicMaterial({ colorWrite: false });
    const casterClear = new THREE.MeshBasicMaterial({ colorWrite: false });
    // glass lets the light through (its own soft shade comes from the AO), so mergeSolids leaves it out
    const casterGeo = mergeSolids(list, false);
    const casterMesh = new THREE.Mesh(casterGeo, caster);
    casterMesh.castShadow = true; bs.add(casterMesh);
    // the caster writes neither colour nor depth where the top-down camera
    // draws the floor: with depth on, the model hid the floor right under it,
    // which was left undrawn (a pale hole ringed by shadow). The shadow pass
    // draws it with its own depth material, so the light still sees it.
    caster.depthWrite = false;
    // each pass adds its shadow / N to the texture (white weighted by how shadowed), so it ends as the average
    const floorMat = new THREE.ShadowMaterial({ color: 0xffffff, opacity: 1 / BAKE_N, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, half * 2), floorMat);
    floor.position.set(c.x, c.y, floorZ); floor.receiveShadow = true; bs.add(floor);
    const light = new THREE.DirectionalLight(0xffffff, 1);
    light.castShadow = true;
    light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: R * 0.2, far: R * 10 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.0005;
    light.target.position.copy(c);
    bs.add(light, light.target);
    const top = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, R * 10);
    top.position.set(c.x, c.y, floorZ + R * 4); top.up.set(0, 1, 0); top.lookAt(c.x, c.y, floorZ); top.updateMatrixWorld(true);
    shadowRT ??= new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
    const was = { target: renderer.getRenderTarget(), auto: renderer.autoClear, enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type, shadowAuto: renderer.shadowMap.autoUpdate,
      clear: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), tone: renderer.toneMapping };
    // the key softbox: overhead, a little to the front-left; plus the sky all round for the soft contact shade
    const key = new THREE.Vector3(-0.35, -0.55, 1).normalize();
    const kx = new THREE.Vector3().crossVectors(key, new THREE.Vector3(0, 0, 1)).normalize(), ky = new THREE.Vector3().crossVectors(kx, key);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    try {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.autoUpdate = true;     // the window's loop turns it off round its own draw; every pass here needs it
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setRenderTarget(shadowRT);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.autoClear = false;
      for (let i = 0; i < BAKE_N; i++) {
        let d;
        if (i % 3 !== 2) {
          // a point on the soft box (a disc about 0.45 wide round the key direction)
          const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.45;
          d = key.clone().addScaledVector(kx, Math.cos(a) * r).addScaledVector(ky, Math.sin(a) * r).normalize();
        } else {
          // the sky: cosine-weighted over the upper hemisphere
          const a = rnd() * Math.PI * 2, u = rnd(), r = Math.sqrt(u);
          d = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, Math.sqrt(Math.max(0.05, 1 - u))).normalize();
        }
        light.position.copy(c).addScaledVector(d, R * 4);
        light.updateMatrixWorld(true); light.target.updateMatrixWorld(true);
        light.shadow.needsUpdate = true;
        renderer.render(bs, top);
      }
    } finally {
      renderer.setRenderTarget(was.target);
      renderer.autoClear = was.auto;
      renderer.shadowMap.enabled = was.enabled;
      renderer.shadowMap.type = was.type;
      renderer.shadowMap.autoUpdate = was.shadowAuto;
      renderer.shadowMap.needsUpdate = true;    // the bake drew its own light's map: the window's must be drawn again
      renderer.toneMapping = was.tone;
      renderer.setClearColor(was.clear, was.alpha);
      light.shadow.map?.dispose();
      floor.geometry.dispose(); floorMat.dispose(); caster.dispose(); casterClear.dispose(); casterGeo.dispose();
    }
    // what the window draws: the averaged shadow, under the model
    if (!shadowFloor) {
      // MULTIPLIED onto what is behind it, not blended: 1 - shadow, so white (no shadow) changes nothing. Not a
      // transparent object on purpose: the window's see-through passes treat those as glass, and drew it solid black.
      shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
        depthWrite: false, toneMapped: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true,
        uniforms: { uMap: { value: shadowRT.texture }, uK: { value: 0.78 } },
        vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: `varying vec2 vUv; uniform sampler2D uMap; uniform float uK;
          void main(){
            float a = clamp(texture2D(uMap, vUv).g, 0.0, 1.0);
            vec2 e = smoothstep(0.0, 0.18, vUv) * smoothstep(0.0, 0.18, 1.0 - vUv);
            gl_FragColor = vec4(vec3(1.0 - a * uK * e.x * e.y), 1.0);
          }`,
      }));
      shadowFloor.renderOrder = -1;
      shadowFloor.name = "studio-shadow";
    }
    shadowFloor.scale.set(half * 2, half * 2, 1);
    shadowFloor.position.set(c.x, c.y, floorZ + 0.02);
    if (!shadowFloor.parent) scene.add(shadowFloor);
    bakeMs = Math.round(performance.now() - t0);
    return true;
  }

  // ---- the scene the occlusion is worked out from: the solid parts only (no grid, lines, labels or glass)
  function buildAoScene(list) {
    aoScene = new THREE.Scene();
    proxies = [];
    aoMesh?.geometry.dispose();
    aoMesh = new THREE.Mesh(mergeSolids(list, true), new THREE.MeshBasicMaterial());
    aoScene.add(aoMesh);
    aoKey = placementKey(list);
    // no floor here: the baked shadow darkens the floor, and a floor plane in the occlusion pass blacked the backdrop out
    if (gtao) gtao.scene = aoScene;
  }
  // parts moved (explode, a drag): the occlusion's copy follows, at most a few times a second while they move
  function followAo(list) {
    const now = performance.now();
    if (now - lastAo < 120) return;
    const k = placementKey(list);
    if (k === aoKey) return;
    lastAo = now;
    buildAoScene(list);
  }

  function ensureComposer() {
    const w = renderer.domElement.width, h = renderer.domElement.height;
    if (!composer) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(1);
      composer.addPass(new RenderPass(scene, camera));
      gtao = new GTAOPass(aoScene || scene, aoCam, w, h);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.85;
      composer.addPass(gtao);
      composer.addPass(new OutputPass());
    }
    if (composer._w !== w || composer._h !== h) { composer.setSize(w, h); composer._w = w; composer._h = h; }
    return composer;
  }
  function tuneAo() {
    if (!gtao || !box) return;
    const R = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 5);
    gtao.updateGtaoMaterial({ radius: R * 0.2, distanceExponent: 1.5, thickness: R * 0.1, scale: 1.4, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  }

  return {
    get on() { return on; },
    status: () => ({ on, status, bakeMs }),
    set(want) {
      if (!want) {
        on = false; status = "off";
        if (shadowFloor) shadowFloor.visible = false;
        if (envBefore !== undefined && envBefore !== null) { scene.environment = envBefore; scene.environmentIntensity = envIntBefore; }
        else if (envBefore === null) { scene.environment = null; scene.environmentIntensity = envIntBefore; }
        envBefore = undefined;
        return this.status();
      }
      on = true; signature = ""; baked = ""; seenFp = ""; status = "on";
      envBefore = scene.environment ?? null; envIntBefore = scene.environmentIntensity ?? 1;
      try { const t = getEnv?.(); if (t) { scene.environment = t; scene.environmentIntensity = 0.75; } } catch { /* no studio room: the stage's own */ }
      if (shadowFloor) shadowFloor.visible = true;
      return this.status();
    },
    // drawn by the window's loop in place of renderer.render while on
    frame() {
      if (!on) return false;
      const now = performance.now();
      const fp = fingerprint();
      if (fp !== seenFp) { seenFp = fp; fpSince = now; }
      // A new shadow is baked once the model has been still for a moment and
      // no build is streaming parts in; until then the last one stays (or
      // none, on the first). Baking per streamed part held the page for 9 s.
      const list = solidMeshes();
      if (fp !== baked && !isBusy() && now - fpSince >= BAKE_SETTLE_MS) {
        baked = fp;
        if (list.length && bake(list)) { buildAoScene(list); tuneAo(); status = "on"; }
        else status = "nothing on screen";
      } else if (aoScene) followAo(list);
      try {
        const cp = ensureComposer();
        if (gtao.scene !== aoScene && aoScene) gtao.scene = aoScene;
        syncAoCam();
        cp.render();
      } catch (e) {
        console.warn("studio look:", e);
        renderer.render(scene, camera);
      }
      // keep frames coming until the pending bake has happened
      return fp !== baked;
    },
    debugShadow() { const N = 512, buf = new Uint16Array(N * N * 4); renderer.readRenderTargetPixels(shadowRT, 0, 0, N, N, buf); const f = THREE.DataUtils.fromHalfFloat; const at = (x, y) => f(buf[(y * N + x) * 4 + 3]); return { corner: at(5, 5), edge: at(256, 20), mid: at(256, 256), q: at(128, 128) }; },
    debugMeshes() { return solidMeshes().map(({ o, clear }) => { const b = new THREE.Box3().setFromObject(o), z = b.getSize(new THREE.Vector3()); const m = Array.isArray(o.material) ? o.material[0] : o.material; return [o.name || o.parent?.name || "?", Math.round(z.x), Math.round(z.y), Math.round(z.z), m.type, m.transparent ? +(m.opacity ?? 1).toFixed(2) : 1, m.colorWrite, m.depthWrite, clear]; }).filter((r) => r[1] > 700 || r[2] > 700 || r[5] < 0.5 || r[6] === false); },
    debugFloor(v) { if (shadowFloor) shadowFloor.visible = !!v; return { half: shadowFloor?.scale.x, z: shadowFloor?.position.z }; },
    debugAoParams(o) { gtao?.updateGtaoMaterial(o); return true; },
    debugAo(mode) { if (gtao) { gtao.output = mode === "ao" ? GTAOPass.OUTPUT.AO : mode === "denoise" ? GTAOPass.OUTPUT.Denoise : mode === "depth" ? GTAOPass.OUTPUT.Depth : mode === "normal" ? GTAOPass.OUTPUT.Normal : GTAOPass.OUTPUT.Default; } return gtao?.output; },
    debug() { const v = new THREE.Vector4(); renderer.getViewport(v); return { buf: [renderer.domElement.width, renderer.domElement.height], css: renderer.getSize(new THREE.Vector2()).toArray(), pr: renderer.getPixelRatio(), viewport: v.toArray(), comp: composer ? [composer._width, composer._height, composer._pixelRatio, composer.renderTarget1.width] : null, gtao: gtao ? [gtao.width, gtao.height] : null, aoKids: aoScene?.children.length, aoBox: aoScene ? new THREE.Box3().setFromObject(aoScene).min.toArray().concat(new THREE.Box3().setFromObject(aoScene).max.toArray()).map((v) => Math.round(v)) : null, same: gtao?.scene === aoScene, cam: [camera.near, camera.far, camera.position.toArray().map(Math.round)] }; },
    dispose() { on = false; composer?.dispose?.(); gtao?.dispose?.(); shadowRT?.dispose(); shadowFloor?.removeFromParent(); },
  };
}

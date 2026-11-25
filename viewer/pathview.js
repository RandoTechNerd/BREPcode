// The window, path-traced: the same picture the hero render gives (light that
// bounces between parts, soft shadows, chrome that mirrors a studio), drawn
// live in the viewport and refining while the view is still.
//
// What it costs: nothing until it is switched on (the tracer, 0.2 MB, is only
// loaded then). On, the GPU works while the picture refines and STOPS when it
// has MAX samples or the view has not changed; orbiting restarts it at low
// resolution so the drag stays smooth. Off, the window is exactly as before.
//
// Uses three-gpu-pathtracer (MIT, Garrett Johnson), bundled with three-mesh-bvh in
// vendor/pathtracer/pathtracer.js.
import * as THREE from "three";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";   // the tracer's own import; named here so the site build ships it
void FullScreenQuad;

// The studio's lights for a traced picture (the window's Real light and render engine "real"): the same rig as the
// Blender render, a big soft key overhead, a broad fill, a strip, two rims, placed round the camera's side of the model
export function studioRig(box, camPos) {
  const g = new THREE.Group();
  const c = box.getCenter(new THREE.Vector3()), size = Math.max(box.getSize(new THREE.Vector3()).length(), 1);
  const toCam = new THREE.Vector3().subVectors(camPos, c).setZ(0).normalize();
  if (toCam.lengthSq() < 0.5) toCam.set(0, -1, 0);
  const side = new THREE.Vector3(-toCam.y, toCam.x, 0);
  const box2 = (dir, w, h, power) => {
    const l = new THREE.RectAreaLight(0xffffff, power, w * size, h * size);
    l.position.copy(c).addScaledVector(dir, size);
    l.up.set(0, 0, 1);      // Z is up: with Y-up aiming a wide box turns on its end
    l.lookAt(c);
    g.add(l);
  };
  const v = (a, b, z) => new THREE.Vector3().addScaledVector(toCam, a).addScaledVector(side, b).setZ(z);
  box2(v(0.5, -0.3, 1.5), 1.8, 1.2, 6);
  box2(v(1.2, 0.9, 0.9), 1.6, 1.2, 2.2);
  box2(v(0.7, -1.3, 0.7), 0.35, 1.6, 2.5);
  box2(v(-1.2, 0.9, 0.6), 0.4, 1.4, 3);
  box2(v(-1.2, -0.9, 0.6), 0.4, 1.4, 2.6);
  return { group: g, floorZ: box.min.z, c, size };
}

export function createPathView({ renderer, camera, modelGroup, getBackground }) {
  let lib = null, pt = null, scene = null, on = false, signature = "", maxSamples = 600, loading = null, lastCam = "";
  let status = "off";

  const camKey = () => camera.matrixWorld.elements.map((v) => v.toFixed(4)).join(",") + camera.fov + camera.aspect;
  // what is on screen: a cheap fingerprint of the model's meshes, to rebuild the traced scene when it changes
  const fingerprint = () => {
    let n = 0, s = 0;
    modelGroup.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { n++; s += (o.geometry.id * 31 + (o.material?.id || 0)) % 1000003; } });
    return n + ":" + s;
  };

  const studioLights = (box) => studioRig(box, camera.position);

  function build() {
    scene = new THREE.Scene();
    const box = new THREE.Box3();
    modelGroup.updateMatrixWorld(true);
    modelGroup.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.visible === false) return;
      const k = new THREE.Mesh(o.geometry, m);
      k.matrixAutoUpdate = false; k.matrix.copy(o.matrixWorld); k.matrixWorld.copy(o.matrixWorld);
      scene.add(k);
      box.expandByObject(o);
    });
    if (box.isEmpty()) return false;
    const rig = studioLights(box);
    scene.add(rig.group);
    // a floor to catch the soft shadow, the colour of the backdrop
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(rig.size * 20, rig.size * 20), new THREE.MeshStandardMaterial({ color: 0xd8dade, roughness: 0.9 }));
    floor.position.set(rig.c.x, rig.c.y, rig.floorZ - 0.05);
    scene.add(floor);
    // the sky: a soft grey gradient, light above, so chrome has something to mirror
    const sky = new lib.GradientEquirectTexture();
    sky.topColor.set(0xf2f3f5); sky.bottomColor.set(0x2a2c30); sky.exponent = 1.6; sky.update();
    scene.environment = sky;
    scene.environmentIntensity = 0.6;
    scene.background = getBackground?.() || new THREE.Color(0x15171b);
    pt.setScene(scene, camera);
    return true;
  }

  async function ensure() {
    if (pt) return;
    loading ??= import("./vendor/pathtracer/pathtracer.js").then((m) => {
      lib = m;
      pt = new m.WebGLPathTracer(renderer);
      pt.tiles.set(2, 2);
      pt.dynamicLowRes = true;        // smooth while you orbit: a quarter-size picture until you stop
      pt.lowResScale = 0.3;
      pt.renderDelay = 60;
      pt.fadeDuration = 200;
      pt.minSamples = 3;
      pt.bounces = 8;
      pt.filterGlossyFactor = 0.5;
    });
    await loading;
  }

  return {
    get on() { return on; },
    status: () => ({ on, status, samples: pt ? Math.floor(pt.samples) : 0, max: maxSamples }),
    async set(want, { samples } = {}) {
      if (samples) maxSamples = Math.max(16, Math.min(5000, samples | 0));
      if (!want) { on = false; status = "off"; return this.status(); }
      status = "loading";
      await ensure();
      on = true; signature = ""; lastCam = "";
      return this.status();
    },
    // called by the window's draw loop in place of renderer.render while on; returns true while it still wants frames
    frame() {
      if (!on || !pt) return false;
      const fp = fingerprint();
      if (fp !== signature) {
        signature = fp;
        status = "building";
        if (!build()) { status = "nothing on screen"; return false; }
        lastCam = camKey();
      }
      const ck = camKey();
      if (ck !== lastCam) { lastCam = ck; pt.updateCamera(); }
      if (pt.samples < maxSamples) {
        pt.renderSample();
        status = "tracing";
        return true;
      }
      status = "done";        // finished: draw nothing more, the canvas keeps the picture and the GPU rests
      return false;
    },
    dispose() { on = false; pt?.dispose?.(); pt = null; loading = null; },
  };
}

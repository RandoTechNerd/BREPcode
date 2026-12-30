// Moving parts, drawn quickly.
//
// Every CAD face is a mesh of its own (so it can be picked, coloured and
// measured), with its edge lines beside it. That is right for a model standing
// still and wrong for one in motion: a nine-cylinder engine is 4,000 draw
// calls a frame, and a laptop shows it as a slide show. While parts move, this
// draws each body as one mesh and one set of edges instead, about 100 calls,
// and hides the real ones. Nothing about the model changes: stop() shows it
// again, standing wherever it was put.
//
// ctx: { THREE, LineSegments2, LineSegmentsGeometry, scene, modelGroup,
//        outlineGroup(), aside() -> [groups to hide], ownerOf(mesh) -> key,
//        blocked() -> bool }

// The model's meshes as few as they can be: one per body and material.
// Each is { rep, geometry, material, own }, rep being the mesh that is moved.
export function mergePieces(THREE, modelGroup, ownerOf) {
  const sets = new Map(), out = [];
  for (const m of modelGroup.children) {
    if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position) continue;
    const g = m.geometry, A = g.attributes;
    const whole = Array.isArray(m.material) || !A.normal || m.isInstancedMesh || m.isSkinnedMesh || g.groups?.length > 1
      || Math.abs(m.scale.x - 1) + Math.abs(m.scale.y - 1) + Math.abs(m.scale.z - 1) > 1e-9;
    if (whole) { out.push({ rep: m, geometry: g, material: m.material, own: false }); continue; }
    const key = `${ownerOf(m)}|${m.material.uuid}|${A.uv ? 1 : 0}|${A.color ? A.color.itemSize : 0}|${m.castShadow}|${m.receiveShadow}`;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(m);
  }
  for (const list of sets.values()) {
    const rep = list[0];
    if (list.length === 1) { out.push({ rep, geometry: rep.geometry, material: rep.material, own: false }); continue; }
    let nv = 0, ni = 0;
    for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const geo = new THREE.BufferGeometry(), index = new Uint32Array(ni);
    const names = ["position", "normal", ...(rep.geometry.attributes.uv ? ["uv"] : []), ...(rep.geometry.attributes.color ? ["color"] : [])];
    for (const n of names) {
      const size = rep.geometry.attributes[n].itemSize, arr = new Float32Array(nv * size);
      let o = 0;
      for (const m of list) {
        const a = m.geometry.attributes[n];
        if (!a.isInterleavedBufferAttribute && !a.normalized && a.array.length === a.count * size) arr.set(a.array, o);
        else for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) arr[o + i * size + k] = a.getComponent(i, k);
        o += a.count * size;
      }
      geo.setAttribute(n, new THREE.BufferAttribute(arr, size));
    }
    let v = 0, i = 0;
    for (const m of list) {
      const g = m.geometry, n = g.attributes.position.count;
      if (g.index) for (let k = 0; k < g.index.count; k++) index[i++] = g.index.array[k] + v;
      else for (let k = 0; k < n; k++) index[i++] = v + k;
      v += n;
    }
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    out.push({ rep, geometry: geo, material: rep.material, own: true });
  }
  return out;
}

export function createCarrier(ctx) {
  const { THREE, scene, modelGroup } = ctx;
  const why = new Set();
  let group = null, pieces = [], put = [];

  function build() {
    if (ctx.blocked?.()) return false;
    const mats = new Set(modelGroup.children.flatMap((m) => (m.isMesh && m.visible ? [].concat(m.material) : [])));
    // see-through parts are drawn in layers that follow the real meshes
    for (const x of mats) if (!x || x.transparent || x.transmission > 0 || x.clippingPlanes?.length) return false;
    const lines = ctx.outlineGroup?.();
    const seen = lines?.visible ? lines.children.filter((o) => o.visible) : [];
    if (seen.some((o) => o.userData.role !== "edge")) return false;   // hidden-line drawing: leave it be
    group = new THREE.Group();
    group.name = "moving-parts";
    pieces = mergePieces(THREE, modelGroup, ctx.ownerOf);
    const byOwner = new Map();
    for (const p of pieces) {
      p.mesh = new THREE.Mesh(p.geometry, p.material);
      p.mesh.castShadow = p.rep.castShadow; p.mesh.receiveShadow = p.rep.receiveShadow; p.mesh.renderOrder = p.rep.renderOrder;
      p.mesh.frustumCulled = false;
      group.add(p.mesh);
    }
    for (const o of seen) {
      const src = o.userData.source, k = ctx.ownerOf(src);
      if (!byOwner.has(k)) byOwner.set(k, { rep: src, list: [] });
      byOwner.get(k).list.push(o);
    }
    for (const { rep, list } of byOwner.values()) {
      let n = 0;
      for (const o of list) n += o.geometry.attributes.instanceStart?.data.array.length || 0;
      if (!n) continue;
      const arr = new Float32Array(n);
      let at = 0;
      for (const o of list) { const a = o.geometry.attributes.instanceStart?.data.array; if (a) { arr.set(a, at); at += a.length; } }
      const geo = new ctx.LineSegmentsGeometry().setPositions(arr), mesh = new ctx.LineSegments2(geo, list[0].material);
      mesh.renderOrder = list[0].renderOrder; mesh.frustumCulled = false;
      group.add(mesh);
      pieces.push({ rep, geometry: geo, own: true, mesh });
    }
    put = [modelGroup, lines, ...(ctx.aside?.() || [])].filter(Boolean).map((o) => [o, o.visible]);
    for (const [o] of put) o.visible = false;
    scene.add(group);
    return true;
  }
  function sync() {
    if (!group) return;
    for (const { rep, mesh } of pieces) { mesh.position.copy(rep.position); mesh.quaternion.copy(rep.quaternion); mesh.scale.copy(rep.scale); }
    ctx.onMove?.();
  }
  function drop() {
    if (!group) return;
    scene.remove(group);
    for (const p of pieces) if (p.own) p.geometry.dispose();
    group = null; pieces = [];
    for (const [o, was] of put) o.visible = was;
    put = [];
    ctx.onMove?.();
  }
  return {
    get on() { return !!group; }, get group() { return group; },
    // the look changed (a part hidden): show the real model, then gather it again
    pause() { drop(); }, resume() { if (why.size && !group) build(); sync(); },
    // who is moving things: "play", "explode", ...; drawn quickly while anyone is
    start(reason) { why.add(reason); if (!group) build(); sync(); return !!group; },
    stop(reason) { why.delete(reason); if (!why.size) drop(); },
    drop() { why.clear(); drop(); },
    sync,
    // the meshes that have to be placed for a frame to be right
    reps: () => pieces.map((p) => p.rep),
  };
}

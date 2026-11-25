// What a finish FEELS like: the fine texture of a real surface, the same in every
// picture BREPcode makes. Brushed steel has streaks, a powder-coated body the soft
// orange peel of its paint, rubber a matte grain, moulded plastic a stipple,
// bead-blasted aluminium a frost, wood its grain. Without them every part looks
// like it was cut from one smooth wax, which is what makes CAD look like CAD.
//
// One table (SURFACE) drives all of it:
//   the window and the quick render: a normal map + roughness map on the part,
//     on millimetre box-projected UVs (a CAD mesh carries none), with mipmaps,
//     so a texture finer than a pixel fades to plain roughness instead of
//     shimmering;
//   Real light (the path tracer) and the GLB: the very same maps and UVs;
//   Blender Cycles (scripts/blender-render.py SURFACE): the same kinds built as
//     procedural nodes at the same sizes in mm.
// Change a size here and in blender-render.py together.
import * as THREE from "three";

// kind: which texture. period: mm one tile covers. depth: normal strength.
// rough: how far the roughness wanders across the texture (0..0.4).
export const SURFACE = {
  brushed:       { kind: "brushed", period: 12, depth: 0.22, rough: 0.25 },
  steel:         { kind: "brushed", period: 12, depth: 0.12, rough: 0.18 },
  copper:        { kind: "brushed", period: 12, depth: 0.08, rough: 0.12 },
  brass:         { kind: "brushed", period: 12, depth: 0.08, rough: 0.12 },
  metal:         { kind: "bead", period: 3, depth: 0.25, rough: 0.2 },
  aluminium:     { kind: "bead", period: 3, depth: 0.3, rough: 0.22 },
  anodised:      { kind: "bead", period: 3, depth: 0.3, rough: 0.22 },
  "black-oxide": { kind: "bead", period: 3, depth: 0.25, rough: 0.2 },
  nickel:        { kind: "bead", period: 3, depth: 0.08, rough: 0.1 },
  "powder-coat": { kind: "peel", period: 16, depth: 0.35, rough: 0.12 },
  enamel:        { kind: "peel", period: 20, depth: 0.12, rough: 0.05 },
  plastic:       { kind: "stipple", period: 5, depth: 0.35, rough: 0.2 },
  matte:         { kind: "stipple", period: 5, depth: 0.25, rough: 0.15 },
  rubber:        { kind: "grain", period: 5, depth: 0.55, rough: 0.25 },
  silicone:      { kind: "grain", period: 6, depth: 0.3, rough: 0.15 },
  tpu:           { kind: "grain", period: 5, depth: 0.3, rough: 0.2 },
  wood:          { kind: "wood", period: 90, depth: 0.25, rough: 0.2 },
  pcb:           { kind: "stipple", period: 4, depth: 0.12, rough: 0.1 },
  // chrome, gloss, glass, clear, ptfe, lamp, and the printed finishes (their layer lines are drawn by the
  // layer shader) are smooth on purpose
};
export const SURFACE_KINDS = ["brushed", "bead", "peel", "stipple", "grain", "wood"];
export const surfaceOf = (finish) => SURFACE[String(finish ?? "").trim().toLowerCase()] || null;

// ---- tileable noise: value noise on a lattice that wraps, so a tile repeats without a seam
function lattice(cx, cy, seed) {
  const g = new Float32Array(cx * cy);
  let s = seed >>> 0 || 1;
  for (let i = 0; i < g.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; g[i] = (s >>> 0) / 4294967296; }
  return g;
}
function noiseField(N, cx, cy, seed) {
  const g = lattice(cx, cy, seed), out = new Float32Array(N * N);
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) {
    const fy = (y / N) * cy, iy = Math.floor(fy), ty = sm(fy - iy), y0 = iy % cy, y1 = (iy + 1) % cy;
    for (let x = 0; x < N; x++) {
      const fx = (x / N) * cx, ix = Math.floor(fx), tx = sm(fx - ix), x0 = ix % cx, x1 = (ix + 1) % cx;
      const a = g[y0 * cx + x0], b = g[y0 * cx + x1], c = g[y1 * cx + x0], d = g[y1 * cx + x1];
      out[y * N + x] = (a + (b - a) * tx) + ((c + (d - c) * tx) - (a + (b - a) * tx)) * ty;
    }
  }
  return out;
}
function fbm(N, octaves, seed) {
  const h = new Float32Array(N * N);
  let tot = 0;
  octaves.forEach(([cx, cy, w], k) => { const f = noiseField(N, cx, cy, seed + k * 977); for (let i = 0; i < h.length; i++) h[i] += f[i] * w; tot += w; });
  for (let i = 0; i < h.length; i++) h[i] /= tot;
  return h;
}
const N = 256;
// height fields in 0..1, one tile each (x runs along u, y along v)
function heightFor(kind) {
  if (kind === "brushed") {
    // streaks along u: changes fast across them (v), barely along them
    const h = fbm(N, [[3, 64, 0.35], [4, 128, 0.35], [6, 256, 0.3]], 11);
    return h;
  }
  if (kind === "bead") return fbm(N, [[64, 64, 0.5], [128, 128, 0.5]], 23);                          // a frost of tiny dents
  if (kind === "peel") return fbm(N, [[8, 8, 0.6], [16, 16, 0.3], [32, 32, 0.1]], 37);              // soft dimples, ~1-2 mm
  if (kind === "stipple") {                                                                         // a moulded texture: fine raised dots
    const h = fbm(N, [[32, 32, 0.6], [64, 64, 0.4]], 41);
    for (let i = 0; i < h.length; i++) { const t = Math.min(1, Math.max(0, (h[i] - 0.42) / 0.2)); h[i] = t * t * (3 - 2 * t); }
    return h;
  }
  if (kind === "grain") return fbm(N, [[24, 24, 0.4], [48, 48, 0.35], [96, 96, 0.25]], 53);          // rubber: matte grain
  if (kind === "wood") {
    // grain lines along u, wavering
    const w = fbm(N, [[2, 4, 0.7], [4, 8, 0.3]], 61), h = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, t = (y / N) * 18 + w[i] * 6;
      h[i] = 0.5 + 0.5 * Math.sin(t * Math.PI * 2) ** 3;
    }
    return h;
  }
  return null;
}

const cache = new Map();
// { normal, rough, color? }: CanvasTextures, repeat-wrapped, one per kind (shared by every part with that kind)
export function surfaceMaps(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const h = heightFor(kind);
  if (!h) { cache.set(kind, null); return null; }
  const at = (x, y) => h[((y + N) % N) * N + ((x + N) % N)];
  const cv = (fill) => { const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d"); const img = g.createImageData(N, N); fill(img.data); g.putImageData(img, 0, 0); return c; };
  // normals from the slope (in units of the tile's own pixels: depth on the material scales them)
  const K = kind === "peel" || kind === "wood" ? 6 : 3;
  const nCanvas = cv((d) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * K, dy = (at(x, y + 1) - at(x, y - 1)) * K;
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  });
  // roughness: three reads the green channel and multiplies the material's roughness by it
  const rCanvas = cv((d) => { for (let i = 0; i < N * N; i++) { const v = (0.6 + 0.4 * h[i]) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } });
  const tex = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.name = `surface-${kind}`;
    return t;
  };
  const out = { normal: tex(nCanvas, false), rough: tex(rCanvas, false) };
  if (kind === "wood") out.color = tex(cv((d) => { for (let i = 0; i < N * N; i++) { const v = (0.72 + 0.28 * h[i]) * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } }), true);
  cache.set(kind, out);
  return out;
}

// Box-projected UVs in millimetres: each vertex takes the two coordinates across the axis its normal points
// along most. A CAD mesh has none, and without them a map has nowhere to go. In place, once per geometry.
export function ensureBoxUV(geometry) {
  if (!geometry?.attributes?.position) return false;
  if (geometry.userData.boxUV && geometry.attributes.uv) return true;
  if (geometry.attributes.uv && !geometry.userData.boxUV) return true;      // a mesh that came with its own UVs keeps them
  if (!geometry.attributes.normal) geometry.computeVertexNormals();
  const p = geometry.attributes.position, n = geometry.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (az >= ax && az >= ay) { uv[i * 2] = x; uv[i * 2 + 1] = y; }
    else if (ax >= ay) { uv[i * 2] = y; uv[i * 2 + 1] = z; }
    else { uv[i * 2] = x; uv[i * 2 + 1] = z; }
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geometry.userData.boxUV = true;
  return true;
}

// Give a material its finish's surface (maps sized in mm) and the mesh its UVs. Returns true when it did.
// A material shared by several meshes is fine: the UVs are on each geometry, the maps on the material.
export function applySurface(material, finish, geometry, { strength = 1 } = {}) {
  const s = surfaceOf(finish);
  if (!s || !material || strength <= 0) return false;
  const maps = surfaceMaps(s.kind);
  if (!maps) return false;
  if (geometry) ensureBoxUV(geometry);      // without one, surfaceUVs() gives the meshes theirs before they draw
  const rep = 1 / s.period;
  const own = (t) => { const c = t.clone(); c.repeat.set(rep, rep); c.needsUpdate = true; c.userData.surfaceKind = s.kind; return c; };
  // a texture per (kind, period): repeat is the texture's, and the same kind can come at two sizes
  const key = `${s.kind}@${s.period}`;
  maps.sized ??= {};
  const m = (maps.sized[key] ??= { normal: own(maps.normal), rough: own(maps.rough), color: maps.color ? own(maps.color) : null });
  material.normalMap = m.normal;
  material.normalScale = new THREE.Vector2(s.depth * strength, s.depth * strength);
  material.roughnessMap = m.rough;
  // the map runs 0.6..1 (mean 0.8): lift the base so the mean roughness is the finish's own
  material.roughness = Math.min(1, material.roughness / 0.8);
  if (m.color) material.map = m.color;
  material.userData.surface = key;
  material.needsUpdate = true;
  return true;
}
// Take a finish's surface off again (a part changed to chrome)
export function clearSurface(material) {
  if (!material?.userData?.surface) return;
  material.normalMap = null; material.roughnessMap = null;
  if (material.map?.userData?.surfaceKind) material.map = null;
  delete material.userData.surface;
  material.needsUpdate = true;
}
// Every mesh under root whose material has a surface gets its UVs (cheap when they all have them)
export function surfaceUVs(root) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.geometry.userData.boxUV || o.geometry.attributes.uv) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.userData?.surface && ensureBoxUV(o.geometry)) n++;
  });
  return n;
}

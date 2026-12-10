// Shine lab: looks that make filament read as shiny from the INSIDE.
//
// One shader patch for MeshPhysicalMaterial and the table of looks it draws. Two things use it:
//   - the Shine lab page (viewer/shine.html, brepcode.com/shine): every look side by side on one model
//   - the app: the "Shine lab" filament (Developer mode) and the named spools that carry a `shine` recipe
//     (viewer/filaments.js), which is how a look that won in the lab becomes what a spool looks like
//
// Loaded on demand. Nothing here runs, and no shader is compiled, until a look is picked.
//
// The patch works in "shine space": the part's own coordinates with Y as the print height. The app builds
// Z-up, so it sets uSlUp and every point, normal and light is swapped on the way in (slSw). Lights are the
// scene's own directional lights, turned into the part's space, so a flake fires when it lines up with a
// real lamp and the field of lit flakes changes as the part turns.

import * as THREE from "three";

// A flake recipe. Every glitter look (and every spool with `shine`) is this with a few numbers changed.
//   dens     cells per mm (one flake per cell at most)      size   flake radius, as a share of its cell
//   fill     share of cells that hold a flake               hex    1 = six-sided flake, 0 = round
//   rainbow  0 = the flake colour (col), 1 = a foil colour per flake that shifts with the angle
//   power    how tight a flash is (higher = rarer, sharper) spread how far flakes tilt off the surface
//   base     how bright a flake is when it is NOT flashing  strength  overall
//   layers   depths of flake (0 = none), spacing mm apart
//   alpha    how solid the body is face-on (1 = opaque)     glow   light inside the body, at its edges
//   dark     how far the body colour is darkened so the flake carries (0 = the colour as given)
//   satin    1 = soft satin skin instead of a gloss coat
export const FLAKE_DEFAULT = { dens: 0.8, size: 0.25, rainbow: 0, hex: 0, strength: 1, power: 40, spread: 1.2, fill: 0.45,
  layers: 3, spacing: 1.3, alpha: 0.72, glow: 0.2, col: "#ffffff", dark: 0.25, satin: 0, base: 0.3 };

// n is the look's number in the shader (uSlLook). The ids are what gets saved, so they never change.
export const SHINE_LOOKS = [
  { id: "plain", n: 0, group: "Shine", name: "Today", note: "Plain gloss plastic, the current look" },
  { id: "iridescent-film", n: 1, group: "Shine", name: "Iridescent film", note: "Colour shifts with viewing angle" },
  { id: "clear-coat", n: 2, group: "Shine", name: "Clear coat", note: "Sharp gloss skin over a softer base" },
  { id: "silk-layers", n: 3, group: "Shine", name: "Silk layers", note: "Layer lines stretch the highlight" },
  { id: "deep-flake", n: 4, group: "Shine", name: "Deep flake", note: "Flakes at three depths, glint by angle" },
  { id: "holo-facets", n: 5, group: "Shine", name: "Holo facets", note: "Tilted cells, each a different rainbow" },
  { id: "inner-glow", n: 6, group: "Shine", name: "Inner glow", note: "Edges and thin walls lit from inside" },
  { id: "silk-film", n: 7, group: "Shine", name: "Silk + film", note: "Silk layers with an iridescent shift" },

  // slightly see-through glitter
  { id: "clear-sparkle", n: 8, group: "Glitter", name: "Clear sparkle", note: "Tinted clear body, mirror flake at 3 depths", fk: {} },
  { id: "rainbow-glitter", n: 9, group: "Glitter", name: "Rainbow glitter", note: "Each flake shifts colour as it turns",
    fk: { rainbow: 1, dens: 0.9, size: 0.27, fill: 0.5, power: 28, alpha: 0.7 } },
  { id: "fine-shimmer", n: 10, group: "Glitter", name: "Fine shimmer", note: "Dense tiny flake, a pearly haze inside",
    fk: { dens: 2.6, size: 0.28, layers: 4, spacing: 0.6, power: 24, spread: 0.8, fill: 0.6, strength: 0.45, alpha: 0.8 } },
  { id: "chunky-hex", n: 11, group: "Glitter", name: "Chunky hex", note: "Big six-sided flake, sparse and bold",
    fk: { dens: 0.42, size: 0.3, hex: 1, spacing: 1.6, power: 120, spread: 1.0, fill: 0.35, strength: 1.3, rainbow: 0.4, alpha: 0.68 } },
  { id: "gold-dust", n: 12, group: "Glitter", name: "Gold dust", note: "Gold flake in the tinted clear body",
    fk: { col: "#ffb830", dens: 1.1, size: 0.27, fill: 0.55, power: 26, strength: 1.2, alpha: 0.7 } },
  { id: "galaxy", n: 13, group: "Glitter", name: "Galaxy", note: "Dark body, fine many-coloured flake",
    fk: { rainbow: 0.85, dens: 1.4, size: 0.22, fill: 0.45, layers: 4, spacing: 1.0, power: 30, alpha: 0.85, dark: 0.8, strength: 1.6 } },
  { id: "satin-frost", n: 14, group: "Glitter", name: "Satin frost", note: "Soft satin skin, shimmer and a glow inside",
    fk: { dens: 1.6, size: 0.24, layers: 4, spacing: 0.8, power: 40, fill: 0.5, strength: 0.7, alpha: 0.78, glow: 0.9, satin: 1 } },

  // holographic cards: a patterned foil panel (with a foil frame on the lab's Card model)
  { id: "rainbow-foil", n: 15, group: "Holo cards", name: "Rainbow foil", note: "Smooth rainbow that sweeps as it tilts", card: true },
  { id: "hex-mosaic", n: 16, group: "Holo cards", name: "Hex mosaic", note: "Dark panel, each hexagon catches its own colour", card: true },
  { id: "shattered", n: 17, group: "Holo cards", name: "Shattered", note: "Cracked-ice shards flashing one by one", card: true },
  { id: "starburst", n: 18, group: "Holo cards", name: "Starburst", note: "Rays fanning from the centre", card: true },
  { id: "guilloche", n: 19, group: "Holo cards", name: "Guilloche", note: "Engraved wave lines with a foil sheen", card: true },

  // the holo colours, but inside a slightly see-through body
  { id: "inner-hex-mosaic", n: 20, group: "Inner holo", name: "Inner hex mosaic", note: "Hex mosaic sunk below a clear tinted skin",
    fk: { layers: 0, alpha: 0.8, dark: 0.6 } },
  { id: "inner-shards", n: 21, group: "Inner holo", name: "Inner shards", note: "Cracked-ice shards floating under the surface",
    fk: { layers: 0, alpha: 0.8, dark: 0.6 } },
  { id: "inner-rainbow", n: 22, group: "Inner holo", name: "Inner rainbow", note: "Soft rainbow foil glowing from inside",
    fk: { layers: 0, alpha: 0.78, dark: 0.5 } },
  { id: "holo-shimmer", n: 23, group: "Inner holo", name: "Holo shimmer", note: "Fine shimmer, every speck a foil colour",
    fk: { dens: 2.4, size: 0.3, layers: 4, spacing: 0.6, power: 14, spread: 1.0, fill: 0.65, strength: 0.8, rainbow: 1, alpha: 0.8, dark: 0.55, base: 0.8 } },
  { id: "holo-hex-flake", n: 24, group: "Inner holo", name: "Holo hex flake", note: "Big hex flakes in foil colours at 3 depths",
    fk: { dens: 0.5, size: 0.34, hex: 1, spacing: 1.5, power: 10, spread: 1.1, fill: 0.5, strength: 1.2, rainbow: 1, alpha: 0.72, dark: 0.5, base: 0.8 } },
  { id: "opal-depth", n: 25, group: "Inner holo", name: "Opal depth", note: "Two shard layers, one behind the other",
    fk: { layers: 0, alpha: 0.78, dark: 0.6 } },
];
export const SHINE_GROUPS = ["Shine", "Glitter", "Holo cards", "Inner holo"];
export const findLook = (id) => SHINE_LOOKS.find((l) => l.id === id) || null;

// A look as somebody would write it in code: its id ("inner-hex-mosaic"), its name ("Inner hex mosaic"),
// in any case, with or without a leading "shine:". Exact after tidying, never a near match: a look that
// silently became a different one is worse than a hint that says it was not found.
const slug = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export function lookNamed(name) {
  const q = slug(String(name ?? "").trim().replace(/^shine\s*:?\s*/i, ""));
  if (!q || q === "plain" || q === "today") return null;
  return SHINE_LOOKS.find((l) => l.id === q) || SHINE_LOOKS.find((l) => slug(l.name) === q) || null;
}
export const lookNames = () => SHINE_LOOKS.filter((l) => l.id !== "plain").map((l) => l.id);

// ------------------------------------------------------------------ uniforms
// One set shared by every material on a page (strength, clarity, which way is up), and one set per material
// (which look, and its recipe), so two parts can wear two looks from the one compiled program.
export function shineShared({ up = 0, light = 0.8, wrap = 0, glint = 1 } = {}) {
  return {
    uSlAmt: { value: 1 },
    uSlClarity: { value: 1 },
    uSlVivid: { value: 0 },
    uSlLayerH: { value: 0.4 },
    uSlCard: { value: new THREE.Vector2(0, 0) },   // half size of a card face in mm; 0 = not a card
    uSlUp: { value: up },                          // 1 = the part's own Z is the print height (the app)
    uSlLight: { value: light },
    // Every pattern is sized in millimetres ON A PART ABOUT 90 mm TALL (the lab's models). uSlScale is
    // the part's size over that, so a 30 mm block wears flake a third the size and reads as the same
    // glitter, not as confetti. 1 = real millimetres.
    uSlScale: { value: 1 },
    // how hard a flake flashes, on top of uSlLight (a stage with soft lamps needs more to get a flash at all)
    uSlGlint: { value: glint },
    // 1 = wrap a flat pattern round the height (seamless on a turned shape standing on the centre line,
    // which is what the lab page shows); 0 = lay it on whichever way each face points (any part)
    uSlWrap: { value: wrap },
  };
}
export function shineUniforms(shared) {
  return {
    ...shared,
    uSlLook: { value: 0 },
    uSlBody: { value: 1 },
    uSlFkA: { value: new THREE.Vector4() },
    uSlFkB: { value: new THREE.Vector4() },
    uSlFkC: { value: new THREE.Vector4() },
    uSlFkD: { value: new THREE.Vector4() },
    uSlFkCol: { value: new THREE.Color(1, 1, 1) },
  };
}

// Put a look on a material: its numbers into the uniforms, and the built-in gloss, film and stretch three
// already has. Never touches the material's colour (the shader darkens the body where a look wants that),
// so it can be called again and again on a part that keeps its own colour.
//   recipe  flake numbers that override the look's own (a spool's `shine.fk`)
//   amt     the strength dial, 0 to 1.5
export function setShineLook(m, u, look, { amt = 1, recipe = null } = {}) {
  const a = Math.min(1, Math.max(0, amt)), n = look.n;
  const f = look.fk || recipe ? { ...FLAKE_DEFAULT, ...(look.fk || {}), ...(recipe || {}) } : null;
  u.uSlLook.value = n;
  m.iridescence = 0; m.clearcoat = 0; m.anisotropy = 0; m.sheen = 0;
  let body = 1, rough = 0.42, metal = 0, env = 0.6;
  const silk = () => { m.anisotropy = 0.85 * a; rough = 0.42 - 0.12 * a; metal = 0.35 * a; };
  const film = (k, lo, hi, ior) => { m.iridescence = k; m.iridescenceIOR = ior; m.iridescenceThicknessRange = [lo, hi]; };
  if (n === 1) { film(a, 120, 520, 1.35); rough = 0.26; metal = 0.65 * a; env = 1.1; }
  if (n === 2) { m.clearcoat = a; m.clearcoatRoughness = 0.04; rough = 0.6; metal = 0.3 * a; }
  if (n === 3) silk();
  if (n === 4) { m.clearcoat = 1; m.clearcoatRoughness = 0.08; rough = 0.3; body = 1 - 0.4 * a; }
  if (n === 5) { rough = 0.35; metal = 0.6 * a; body = 1 - 0.82 * a; }
  if (n === 6) { rough = 0.5; m.sheen = a; m.sheenColor.copy(m.color); m.sheenRoughness = 0.4; }
  if (n === 7) { silk(); film(a, 150, 480, 1.3); metal = 0.6 * a; env = 1; }
  if (look.card) {
    // a dark tinted panel, so the foil colours carry
    body = 0.16; metal = 0.55; rough = 0.32; env = 1;
    m.clearcoat = 0.6; m.clearcoatRoughness = 0.08; film(0.6, 150, 480, 1.3);
  }
  if (f && n >= 8) {
    m.clearcoat = f.satin ? 0 : 1; m.clearcoatRoughness = 0.06;
    rough = f.satin ? 0.55 : 0.28;
    body = 1 - f.dark * a;
    // seen through: the far wall first, then the near one over it
    m.transparent = true; m.opacity = 1; m.depthWrite = true; m.side = THREE.DoubleSide;
  }
  const ff = f || FLAKE_DEFAULT;
  u.uSlFkA.value.set(ff.dens, ff.size, ff.rainbow, ff.hex);
  u.uSlFkB.value.set(ff.strength, ff.power, ff.spread, ff.fill);
  u.uSlFkC.value.set(ff.layers, ff.spacing, ff.alpha, ff.glow);
  u.uSlFkD.value.set(ff.base, 0, 0, 0);
  u.uSlFkCol.value.set(ff.col);
  u.uSlBody.value = body;
  m.roughness = rough; m.metalness = metal; m.envMapIntensity = env;
  m.needsUpdate = true;
}

// take a look off again (the material's own roughness and colour are the caller's to put back)
export function clearShine(m, u) {
  if (u) u.uSlLook.value = 0;
  m.iridescence = 0; m.clearcoat = 0; m.anisotropy = 0; m.sheen = 0;
  m.needsUpdate = true;
}

// ------------------------------------------------------------------ the shader
// ONE varying, the position. The app's own material patch already sends four and three sends its own, and a
// tablet's graphics chip allows as few as 15 in all: with six more from here the program did not link there
// and the model drew as garbage (the lab page, which has no other patch, was fine). The normal and the
// view direction come from what three already sends, turned back into the part's own space.
const VERT_PARS = `
varying vec3 vSlPos;`;
const VERT_MAIN = `
vSlPos = position;`;

const FRAG_PARS = `
varying vec3 vSlPos;
#ifndef USE_NORMALMAP_OBJECTSPACE
uniform mat3 normalMatrix;
#endif
uniform int uSlLook; uniform float uSlAmt; uniform float uSlLayerH; uniform float uSlClarity;
uniform float uSlUp; uniform float uSlWrap; uniform float uSlLight; uniform float uSlScale; uniform float uSlGlint; uniform float uSlVivid; uniform float uSlBody;
uniform vec2 uSlCard; uniform vec4 uSlFkA; uniform vec4 uSlFkB; uniform vec4 uSlFkC; uniform vec4 uSlFkD; uniform vec3 uSlFkCol;
// into shine space, where Y is the print height (the swap is its own inverse)
vec3 slSw(vec3 v){ return uSlUp > 0.5 ? v.xzy : v; }
vec3 slHash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
// a foil colour for a number; Vivid pushes each channel off the middle so it reads as a colour, not a tint
vec3 slPal(float t){
  vec3 c = 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.33, 0.67)));
  return mix(c, clamp((c - 0.3) / 0.6, 0.0, 1.0), uSlVivid);
}
void slVoro(vec3 x, out vec3 id, out float edge){
  vec3 p = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0; vec3 best = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) {
    vec3 g = vec3(float(i), float(j), float(k));
    vec3 r = g + slHash(p + g) - f; float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; best = p + g; } else if (d < d2) { d2 = d; }
  }
  id = slHash(best + 0.5); edge = sqrt(d2) - sqrt(d1);
}
// hexagon grid: xy = position inside the cell, zw = which cell
vec4 slHex(vec2 p){
  vec2 s = vec2(1.0, 1.7320508);
  vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - hC.xy * s, p - (hC.zw + 0.5) * s);
  return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
}
// a flat pattern laid on whichever way the surface faces, so a box wears it on every side
vec2 slPlane(vec3 p, vec3 n){
  vec3 a = abs(n);
  return a.z >= a.x && a.z >= a.y ? p.xy : (a.x >= a.y ? p.zy : p.xz);
}
vec3 slL[5]; float slLI[5]; int slNL;`;

// right after three has its shading normal: gather the lights, then bend the normal where a look needs it
const FRAG_NORMAL = `
mat3 vSlNM = normalMatrix;   // view space <- the part's space; a view-space vector times it goes back
slNL = 0;
#if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    if (slNL >= 5) break;
    slL[slNL] = slSw(normalize(directionalLights[i].direction * vSlNM));
    slLI[slNL] = dot(directionalLights[i].color, vec3(0.3, 0.5, 0.2)) * uSlLight;
    slNL++;
  }
#endif
if (slNL == 0) { slL[0] = normalize(vec3(0.5, 0.8, 0.6)); slLI[0] = 1.0; slNL = 1; }
vec3 slP = slSw(vSlPos) / uSlScale;   // pattern space: millimetres on a 90 mm part
vec3 slN = slSw(normalize(nonPerturbedNormal * vSlNM));   // three has already turned it to face the eye
vec3 slV = slSw(normalize(vViewPosition * vSlNM));
vec3 slUpV = vSlNM * slSw(vec3(0.0, 1.0, 0.0));
vec3 slFacetN = slN; vec3 slId = vec3(0.0); float slEdge = 1.0;
vec4 slHoloK = vec4(0.0); float slHoloPh = 0.0; float slFrame = 0.0;
diffuseColor.rgb *= uSlBody;
if (uSlLook == 3 || uSlLook == 7) {
  // layer lines: a ripple along the print height, faded out before it can alias
  float h = slP.y * uSlScale / uSlLayerH;   // layer lines stay real millimetres
  float vis = 1.0 - smoothstep(0.2, 0.55, fwidth(h));
  float side = 1.0 - abs(slN.y);
  normal = normalize(normal + slUpV * (cos(6.2831853 * h) * 0.32 * vis * side * uSlAmt));
}
if (uSlLook == 5) {
  float e; slVoro(slP / 5.0, slId, e);
  slEdge = smoothstep(0.015, 0.07, e);
  vec3 tilt = (slHash(slId * 91.7) - 0.5) * 0.9 * uSlAmt;
  slFacetN = normalize(slN + tilt);
  normal = normalize(normal + vSlNM * slSw(tilt * 0.6));
}
if (uSlLook >= 15 && uSlLook < 20) {
  bool isCard = uSlCard.x > 0.0;
  vec2 cp = isCard ? slP.xy : slPlane(slP, slN);
  vec3 tilt = vec3(0.0);
  if (isCard) {
    // the foil frame: a rounded bead round the edge of the face, a groove, then the panel
    bool face = abs(slN.z) > 0.5;
    vec2 q = abs(cp) - (uSlCard - 4.0);
    float d = 4.0 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0));
    vec2 g = (q.x > 0.0 && q.y > 0.0) ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
    g *= sign(cp);
    slFrame = face ? 1.0 - smoothstep(3.7, 4.1, d) : 1.0;
    if (face) tilt = vec3(g * 0.7 * cos(3.14159 * clamp(d, 0.0, 4.0) / 4.0), 0.0) * slFrame;
    slEdge = face ? 1.0 - 0.75 * smoothstep(3.6, 4.0, d) * (1.0 - smoothstep(4.1, 4.6, d)) : 1.0;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.82, 0.88), slFrame);
    metalnessFactor = mix(metalnessFactor, 1.0, slFrame);
    roughnessFactor = mix(roughnessFactor, 0.2, slFrame);
  }
  float panel = 1.0 - slFrame;
  vec2 t2 = vec2(0.0);
  if (uSlLook == 15) {
    slHoloK = vec4(2.6, 3.0, 2.5, 0.42); slHoloPh = (cp.x + cp.y * 0.6) * 0.03;
  } else if (uSlLook == 16) {
    vec4 hx = slHex(cp / 4.6);
    slId = slHash(vec3(hx.zw, 3.1));
    float hd = max(dot(abs(hx.xy), vec2(0.5, 0.866)), abs(hx.x));
    slEdge *= mix(1.0, smoothstep(0.0, 0.05, 0.5 - hd), panel);
    t2 = (slId.xy - 0.5) * 0.9;
    slHoloK = vec4(2.6, 9.0, 0.0, 0.07);
  } else if (uSlLook == 17) {
    float e; slVoro(vec3(cp / 8.0, 0.37), slId, e);
    slEdge *= mix(1.0, smoothstep(0.01, 0.05, e), panel);
    t2 = (slHash(slId * 91.7).xy - 0.5) * 1.1;
    slHoloK = vec4(3.0, 7.0, 0.5, 0.12);
  } else if (uSlLook == 18) {
    float a = atan(cp.y, cp.x), ray = floor(a * 48.0 / 6.2831853);
    float flip = mod(ray, 2.0) < 1.0 ? 0.45 : -0.45;
    t2 = vec2(-sin(a), cos(a)) * flip * smoothstep(1.0, 5.0, length(cp));
    slId = slHash(vec3(ray, 1.0, 2.0)); slHoloPh = slId.x * 0.35;
    slHoloK = vec4(2.0, 5.0, 1.0, 0.2);
  } else {
    float u = cp.x * 0.22 + 1.5 * sin(cp.y * 0.09);
    float ph = cp.y * 2.2 + 3.2 * sin(u);
    vec2 gr = vec2(3.2 * cos(u) * 0.22, 2.2 + 3.2 * cos(u) * 1.5 * cos(cp.y * 0.09) * 0.09);
    float vis = 1.0 - smoothstep(0.25, 0.6, fwidth(ph) / 6.2831853);
    t2 = normalize(gr) * cos(ph) * 0.42 * vis;
    slHoloPh = cp.y * 0.01; slHoloK = vec4(2.4, 6.0, 1.5, 0.18);
  }
  // the pattern's tilt lies in the face it is drawn on
  vec3 a3 = abs(slN);
  vec3 t3 = isCard || (a3.z >= a3.x && a3.z >= a3.y) ? vec3(t2, 0.0) : (a3.x >= a3.y ? vec3(0.0, t2.y, t2.x) : vec3(t2.x, 0.0, t2.y));
  tilt += t3 * panel;
  tilt *= uSlAmt;
  slFacetN = normalize(slN + tilt);
  normal = normalize(normal + vSlNM * slSw(tilt * 0.6));
}`;

// The highlight of a printed wall stretches ACROSS its layer lines, so the stretch direction is "up, laid
// onto the surface". Set outright, never from the UVs: a built part has none.
const FRAG_ANISO = `
#ifdef USE_ANISOTROPY
{
  vec3 slT = slUpV - normal * dot(slUpV, normal);
  if (length(slT) < 0.08) { slT = vSlNM[0] - normal * dot(vSlNM[0], normal); }
  if (length(slT) < 0.08) { slT = vSlNM[2] - normal * dot(vSlNM[2], normal); }
  material.anisotropyT = normalize(slT);
  material.anisotropyB = normalize(cross(normal, material.anisotropyT));
}
#endif`;

const FRAG_OUT = `
vec3 slAdd = vec3(0.0);
bool slGlit = (uSlLook >= 8 && uSlLook < 15) || uSlLook >= 20;
if (uSlLook == 20 || uSlLook == 21 || uSlLook == 22 || uSlLook == 25) {
  // a foil layer sunk into the body: the pattern is looked up where the bent view ray reaches its depth,
  // so it slides under the gloss as the part turns
  vec3 rd = gl_FrontFacing ? refract(-slV, slN, 0.667) : slV;
  float down = max(abs(dot(rd, slN)), 0.3);
  int nI = uSlLook == 25 ? 2 : 1;
  for (int k = 0; k < 2; k++) {
    if (k >= nI) break;
    float depth = 1.2 + float(k) * 2.4;
    vec3 q = slP + rd * (depth / down);
    vec3 id = vec3(0.0); float edge = 1.0; vec3 tilt = vec3(0.0); float ph = 0.0; vec4 K;
    if (uSlLook == 20) {
      // flat across a card; else wrapped round the height (41 cells to the turn, so no seam) or laid on each face
      vec2 uv = uSlCard.x > 0.0 ? q.xy : (uSlWrap > 0.5 ? vec2(atan(q.z, q.x) * 30.0165, q.y) : slPlane(q, slN));
      vec4 hx = slHex(uv / 4.6);
      id = slHash(vec3(hx.zw, 3.1));
      float hd = max(dot(abs(hx.xy), vec2(0.5, 0.866)), abs(hx.x));
      edge = smoothstep(0.0, 0.06, 0.5 - hd);
      tilt = (slHash(id * 91.7) - 0.5) * 0.9; K = vec4(2.6, 9.0, 0.0, 0.12);
    } else if (uSlLook == 22) {
      ph = dot(q, vec3(0.02, 0.03, 0.015)) + 0.2 * sin(q.x * 0.15 + q.y * 0.11 + q.z * 0.13);
      K = vec4(2.6, 4.0, 2.5, 0.24);
    } else {
      float e; slVoro(q / (5.0 + float(k) * 3.0) + float(k) * 7.7, id, e);
      edge = smoothstep(0.015, 0.07, e);
      tilt = (slHash(id * 91.7) - 0.5) * 1.0; K = vec4(3.0, 7.0, 0.5, 0.15);
    }
    vec3 nf = normalize(slN + tilt * uSlAmt);
    vec3 r = reflect(-slV, nf);
    float nv = max(dot(nf, slV), 0.0);
    vec3 c = slPal(nv * 2.2 + id.y + ph + dot(slV.xy, vec2(1.3, 0.7)) * K.z) * K.w;
    for (int i = 0; i < 5; i++) {
      if (i >= slNL) break;
      float sp = max(dot(r, slL[i]), 0.0);
      c += slPal(sp * K.x + nv * 1.4 + id.x + ph) * pow(sp, K.y) * slLI[i] * 1.6;
    }
    // seen through tinted plastic: deeper is dimmer and takes on the body colour (less so when Vivid)
    vec3 through = mix(vec3(1.0), min(diffuseColor.rgb * 4.0 + 0.2, vec3(1.0)), (0.12 + 0.3 * float(k)) * (1.0 - 0.7 * uSlVivid));
    slAdd += c * edge * exp(-depth * 0.16) * through * uSlFkB.x * uSlAmt * (1.0 + 0.5 * uSlVivid);
  }
}
if (uSlLook == 4 || slGlit) {
  // flake below the surface: each layer is looked up where the bent view ray reaches its depth, so the
  // layers slide past each other as the part turns. On the far wall (seen through the body) "below the
  // surface" is toward the eye.
  bool slFront = gl_FrontFacing;
  vec3 rd = slFront ? refract(-slV, slN, 0.667) : slV;
  float down = max(abs(dot(rd, slN)), 0.3);
  int nL = int(uSlFkC.x); float cover = 0.0;
  for (int k = 0; k < 4; k++) {
    if (k >= nL) break;
    float depth = 0.25 + float(k) * uSlFkC.y;
    vec3 g = (slP + rd * (depth / down)) * uSlFkA.x * (1.0 - float(k) * 0.12) + float(k) * 17.3;
    vec3 ci = floor(g); vec3 h = slHash(ci);
    if (h.x < uSlFkB.w) {
      vec3 ctr = 0.3 + 0.4 * slHash(ci + 7.1);
      vec3 fn = normalize(slN + (slHash(ci + 3.7) - 0.5) * uSlFkB.z);
      vec3 dv = fract(g) - ctr;
      float sz = uSlFkA.y * (0.7 + 0.6 * h.z);
      float dist = length(dv);
      if (uSlFkA.w > 0.5) {
        // six-sided flake: measured in the flake's own plane
        vec3 fu = normalize(cross(fn, vec3(0.31, 0.83, 0.46))); vec3 fv = cross(fn, fu);
        vec2 q = abs(vec2(dot(dv, fu), dot(dv, fv)));
        dist = max(q.x * 0.866 + q.y * 0.5, q.y);
      }
      float soft = 0.25 + float(k) * 0.18;   // deeper flake sits a little out of focus
      float disc = 1.0 - smoothstep(sz * (1.0 - soft), sz, dist);
      vec3 r = reflect(-slV, fn);
      // every flake is faintly there in its own colour; the ones angled at a light flash, and a flash
      // stays coloured instead of burning to white
      float gl = 0.0;
      for (int i = 0; i < 5; i++) { if (i >= slNL) break; gl += pow(max(dot(r, slL[i]), 0.0), uSlFkB.y) * slLI[i]; }
      gl = uSlFkD.x + min(gl * 5.0 * uSlGlint, 2.4);
      vec3 fc = mix(uSlFkCol, slPal(h.y + dot(fn, slV) * 0.8), uSlFkA.z);
      vec3 tint = mix(vec3(1.0), min(diffuseColor.rgb * 3.0 + 0.15, vec3(1.0)), float(k) * 0.3);
      slAdd += fc * tint * gl * disc * exp(-depth * 0.28) * uSlFkB.x * uSlAmt;
      cover = max(cover, disc * exp(-depth * 0.28));
    }
  }
  if (slGlit) {
    // a flake hides the plastic behind it, so it shows in its own colour
    outgoingLight *= 1.0 - 0.85 * cover * min(uSlAmt, 1.0);
    // the see-through body: clearer face-on, denser toward the silhouette, and solid wherever a flake lights
    float nv = max(dot(slN, slV), 0.0);
    float rim = pow(1.0 - nv, 2.2);
    slAdd += pow(diffuseColor.rgb, vec3(0.6)) * (0.04 + rim * 0.35) * uSlFkC.w;
    float a = mix(mix(1.0, uSlFkC.z, uSlClarity), 1.0, rim * 0.8);
    if (!slFront) { outgoingLight *= 0.6; slAdd *= 0.75; }
    diffuseColor.a = clamp(a + dot(slAdd, vec3(0.3)), 0.0, 1.0);
  }
}
if (uSlLook == 5 || (uSlLook >= 15 && uSlLook < 20)) {
  // foil colour: the hue comes from the angle between the facet, the eye and each light
  vec4 K = uSlLook == 5 ? vec4(2.6, 9.0, 0.0, 0.07) : slHoloK;
  vec3 r = reflect(-slV, slFacetN);
  float nv = max(dot(slFacetN, slV), 0.0);
  vec3 c = slPal(nv * 2.2 + slId.y + slHoloPh + dot(slV.xy, vec2(1.3, 0.7)) * K.z) * K.w;
  for (int i = 0; i < 5; i++) {
    if (i >= slNL) break;
    float s = max(dot(r, slL[i]), 0.0);
    c += slPal(s * K.x + nv * 1.4 + slId.x + slHoloPh) * pow(s, K.y) * slLI[i] * 1.6;
  }
  outgoingLight *= mix(0.3, 1.0, slEdge);
  slAdd += c * slEdge * (1.0 - slFrame) * uSlAmt * (1.0 + 0.4 * uSlVivid);
}
if (uSlLook == 6) {
  float nv = max(dot(slN, slV), 0.0);
  float rim = pow(1.0 - nv, 2.2);
  float back = 0.0;
  for (int i = 0; i < 3; i++) { if (i >= slNL) break; back += pow(max(dot(-slV, slL[i]), 0.0), 2.0) * slLI[i]; }
  vec3 inner = pow(diffuseColor.rgb, vec3(0.6)) * 1.25;
  slAdd += inner * (0.03 + rim * 0.42 + back * (0.15 + 0.85 * rim) * 0.4) * uSlAmt;
}
outgoingLight += slAdd;`;

// Add the looks to a MeshPhysicalMaterial's shader. Call from onBeforeCompile, AFTER any patch of the
// host's own: each insert keeps the #include it hangs on, so the two stack.
export function patchShine(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>" + VERT_PARS)
    .replace("#include <begin_vertex>", "#include <begin_vertex>" + VERT_MAIN);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>" + FRAG_PARS)
    .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>" + FRAG_NORMAL)
    .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>" + FRAG_ANISO)
    .replace("#include <opaque_fragment>", FRAG_OUT + "\n#include <opaque_fragment>");
}

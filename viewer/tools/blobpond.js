// Colour pond: picking filament colours by playing with the picture's colours.
//
// The picture is broken into about 28 colour blobs, each sized by how much of
// the picture it covers, floating on a colour wheel (colour round the rim,
// greys in the middle). Each filament is a CLAIM on one blob:
//
//   * click a free blob: it becomes a filament;
//   * drag out from a filament's blob (or scroll on it): its reach grows and
//     the blobs close to it in colour slide in and are absorbed. The filament's
//     colour is the picture-weighted mix of everything it absorbed;
//   * click a filament's blob again: it lets go (two filaments stay at least);
//   * click an absorbed blob: it breaks away as a filament of its own;
//   * click the little picture: the blob under the cursor, same as clicking it.
//
// Why blobs, not k-means straight onto the filament count: k-means splits the
// picture by how many pixels share a colour, so a big background takes two or
// three filaments and a small green or a dark outline gets merged away. With
// 28 blobs every distinct colour is still on show, and autoClaims picks the
// starting filaments far apart in colour, weighted only gently by size.
//
// Everything above mountPond() is pure (no DOM) and tested in test/blobpond.js.

// ---------------------------------------------------------------- colour
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toSrgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(Math.max(0, v), 1 / 2.4) - 0.055);
const fLab = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB 0..1 -> CIE Lab (D65). ΔE (plain distance in Lab) about 2.3 is "just visible". */
export function rgbToLab([r, g, b]) {
  const R = toLin(r), G = toLin(g), B = toLin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = fLab(x), fy = fLab(y), fz = fLab(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export const deltaE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const hex2 = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
export const rgbHex = (rgb) => "#" + rgb.map(hex2).join("");

// ---------------------------------------------------------------- blobs
/**
 * The picture's colour blobs: k-means in Lab over a sample of its pixels.
 * Returns { blobs: [{ rgb, lab, share }], map, mw, mh } where share is the
 * fraction of the picture the blob covers (they add to 1) and map is a small
 * (mw x mh) copy of the picture holding each pixel's blob index (for the
 * picture you can click, and for lighting up a blob's pixels).
 */
export function pictureBlobs(img, { n = 28, samples = 9000, iters = 12, seed = 11, mapMax = 220 } = {}) {
  const { width: W, height: H, data } = img;
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const rgbAt = (p) => { const a = data[p + 3] / 255; return [0, 1, 2].map((c) => (data[p + c] / 255) * a + (1 - a)); };
  const m = Math.min(samples, W * H);
  const lab = new Float32Array(m * 3), rgb = new Float32Array(m * 3);
  for (let i = 0; i < m; i++) {
    const idx = m === W * H ? i : Math.floor(rnd() * W * H);
    const c = rgbAt(idx * 4), L = rgbToLab(c);
    for (let k = 0; k < 3; k++) { lab[i * 3 + k] = L[k]; rgb[i * 3 + k] = c[k]; }
  }
  const k = Math.min(n, m);
  const cen = new Float32Array(k * 3);
  const d2 = new Float32Array(m).fill(Infinity);
  const d = (i, j) => (lab[i * 3] - cen[j * 3]) ** 2 + (lab[i * 3 + 1] - cen[j * 3 + 1]) ** 2 + (lab[i * 3 + 2] - cen[j * 3 + 2]) ** 2;
  // k-means++ start: far-apart colours, so small distinct areas get a centre
  const f0 = Math.floor(rnd() * m);
  for (let c = 0; c < 3; c++) cen[c] = lab[f0 * 3 + c];
  for (let j = 1; j < k; j++) {
    let sum = 0;
    for (let i = 0; i < m; i++) { const v = d(i, j - 1); if (v < d2[i]) d2[i] = v; sum += d2[i]; }
    let r = rnd() * sum, pick = 0;
    for (let i = 0; i < m; i++) { r -= d2[i]; if (r <= 0) { pick = i; break; } }
    for (let c = 0; c < 3; c++) cen[j * 3 + c] = lab[pick * 3 + c];
  }
  const asg = new Int32Array(m);
  const nearest = (L0, L1, L2) => {
    let bj = 0, bd = Infinity;
    for (let j = 0; j < k; j++) {
      const v = (L0 - cen[j * 3]) ** 2 + (L1 - cen[j * 3 + 1]) ** 2 + (L2 - cen[j * 3 + 2]) ** 2;
      if (v < bd) { bd = v; bj = j; }
    }
    return bj;
  };
  let sums = new Float64Array(k * 7);
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < m; i++) asg[i] = nearest(lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]);
    sums = new Float64Array(k * 7);
    for (let i = 0; i < m; i++) {
      const j = asg[i] * 7;
      for (let c = 0; c < 3; c++) { sums[j + c] += lab[i * 3 + c]; sums[j + 3 + c] += toLin(rgb[i * 3 + c]); }
      sums[j + 6]++;
    }
    for (let j = 0; j < k; j++) if (sums[j * 7 + 6]) for (let c = 0; c < 3; c++) cen[j * 3 + c] = sums[j * 7 + c] / sums[j * 7 + 6];
  }
  // keep the blobs that hold pixels; colour = mean in linear light
  const keep = [], remap = new Int32Array(k).fill(-1);
  for (let j = 0; j < k; j++) {
    const cnt = sums[j * 7 + 6];
    if (!cnt) continue;
    remap[j] = keep.length;
    const c = [0, 1, 2].map((q) => toSrgb(sums[j * 7 + 3 + q] / cnt));
    keep.push({ rgb: c, lab: rgbToLab(c), share: cnt / m });
  }
  // the small clickable map
  const sc = Math.min(1, mapMax / Math.max(W, H));
  const mw = Math.max(1, Math.round(W * sc)), mh = Math.max(1, Math.round(H * sc));
  const map = new Int16Array(mw * mh), mapRgb = new Uint8ClampedArray(mw * mh * 4);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const p = (Math.min(H - 1, Math.floor((y + 0.5) / sc)) * W + Math.min(W - 1, Math.floor((x + 0.5) / sc))) * 4;
    const c = rgbAt(p), L = rgbToLab(c);
    map[y * mw + x] = remap[nearest(L[0], L[1], L[2])];
    const q = (y * mw + x) * 4;
    mapRgb[q] = c[0] * 255; mapRgb[q + 1] = c[1] * 255; mapRgb[q + 2] = c[2] * 255; mapRgb[q + 3] = 255;
  }
  return { blobs: keep, map, mapRgb, mw, mh };
}

// ---------------------------------------------------------------- claims
/**
 * Which claim owns each blob. A claim { seed, reach } owns its seed blob and
 * every blob within `reach` (ΔE) of the seed's colour. Where reaches overlap
 * the stronger pull wins: the claim the blob sits deepest inside
 * (reach - distance), so growing a filament steals its neighbours' blobs,
 * not just the free ones. With equal reaches that is simply the nearer seed.
 * Unowned blobs get -1 (the print still paints them with whichever filament
 * stack matches best; they just don't steer a colour).
 */
export function owners(blobs, claims) {
  return blobs.map((b, i) => {
    let best = -1, bs = -Infinity;
    claims.forEach((c, ci) => {
      if (c.seed === i) { best = ci; bs = Infinity; return; }
      const v = deltaE(b.lab, blobs[c.seed].lab);
      if (v <= c.reach && c.reach - v > bs) { bs = c.reach - v; best = ci; }
    });
    return best;
  });
}

/** A claim's colour: the picture-weighted mix (in linear light) of the blobs it owns. */
export function claimColour(blobs, own, ci) {
  let w = 0;
  const acc = [0, 0, 0];
  blobs.forEach((b, i) => {
    if (own[i] !== ci) return;
    w += b.share;
    for (let c = 0; c < 3; c++) acc[c] += toLin(b.rgb[c]) * b.share;
  });
  return w ? acc.map((v) => toSrgb(v / w)) : null;
}

/** How much of the picture each claim covers (owned blobs' shares). */
export function claimShares(blobs, own, count) {
  const out = new Array(count).fill(0);
  blobs.forEach((b, i) => { if (own[i] >= 0) out[own[i]] += b.share; });
  return out;
}

/**
 * Starting filaments: k blobs far apart in colour. The first is the biggest;
 * each next one maximises (ΔE to the nearest chosen) x share^0.2, so a small
 * but clearly different colour (a green leaf, a dark outline) beats a second
 * shade of the big background. All claims get one reach, wide enough that
 * each takes in the blobs nearer to it than to any other claim (up to ΔE 30).
 * Claims come back sorted dark to light (the usual bottom-to-top stack).
 */
export function autoClaims(blobs, k) {
  if (!blobs.length) return [];
  k = Math.max(1, Math.min(k, blobs.length));
  let first = 0;
  blobs.forEach((b, i) => { if (b.share > blobs[first].share) first = i; });
  const seeds = [first];
  while (seeds.length < k) {
    let best = -1, bv = -1;
    blobs.forEach((b, i) => {
      if (seeds.includes(i)) return;
      const dmin = Math.min(...seeds.map((s) => deltaE(b.lab, blobs[s].lab)));
      const v = dmin * Math.pow(Math.max(b.share, 1e-4), 0.2);
      if (v > bv) { bv = v; best = i; }
    });
    if (best < 0) break;
    seeds.push(best);
  }
  const claims = seeds.map((s) => ({ seed: s, reach: 0 }));
  // reach: the farthest blob that is nearest to this seed (capped)
  blobs.forEach((b, i) => {
    let ci = 0, bd = Infinity;
    seeds.forEach((s, j) => { const v = deltaE(b.lab, blobs[s].lab); if (v < bd) { bd = v; ci = j; } });
    if (bd <= 30) claims[ci].reach = Math.max(claims[ci].reach, bd + 0.01);
  });
  // one shared reach, so at the start every blob is its nearest filament's
  // (the stronger pull wins in owners(): with equal reaches, the nearer seed)
  const shared = Math.max(...claims.map((c) => c.reach));
  for (const c of claims) c.reach = shared;
  claims.sort((a, b) => blobs[a.seed].lab[0] - blobs[b.seed].lab[0]);
  return claims;
}

/** The blob nearest in colour to an sRGB colour (for filaments that came from elsewhere). */
export function nearestBlob(blobs, rgb) {
  const L = rgbToLab(rgb);
  let best = 0, bd = Infinity;
  blobs.forEach((b, i) => { const v = deltaE(b.lab, L); if (v < bd) { bd = v; best = i; } });
  return best;
}

/**
 * Where each blob floats: angle = its hue, distance from the middle = how
 * colourful it is (greys in the middle), size = sqrt(share). Then pushed apart
 * until no two overlap. Coordinates fit a w x h box.
 */
export function pondLayout(blobs, w, h) {
  const R0 = Math.min(w, h) / 2 - 6;
  const total = blobs.reduce((s, b) => s + b.share, 0) || 1;
  // radii: areas proportional to share, all together filling ~42% of the disc
  const fill = 0.42 * Math.PI * R0 * R0;
  const rad = blobs.map((b) => Math.max(5, Math.sqrt((b.share / total) * fill / Math.PI)));
  const maxR = Math.min(w, h) * 0.2;
  for (let i = 0; i < rad.length; i++) rad[i] = Math.min(rad[i], maxR);
  const pos = blobs.map((b, i) => {
    const [L, a, bb] = b.lab;
    const chroma = Math.hypot(a, bb), ang = Math.atan2(-bb, a);
    const r = Math.min(1, chroma / 80) * (R0 - rad[i]) * 0.9 + (1 - Math.min(1, chroma / 80)) * (L / 100 - 0.5) * R0 * 0.3;
    return [w / 2 + Math.cos(ang) * r, h / 2 + Math.sin(ang) * r];
  });
  for (let it = 0; it < 160; it++) {
    let moved = 0;
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) {
      let dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1];
      let dd = Math.hypot(dx, dy);
      const need = rad[i] + rad[j] + 3;
      if (dd >= need) continue;
      if (dd < 1e-6) { dx = Math.cos(i + j); dy = Math.sin(i + j); dd = 1; }
      const push = (need - dd) / 2, ux = dx / dd, uy = dy / dd;
      pos[i][0] -= ux * push; pos[i][1] -= uy * push; pos[j][0] += ux * push; pos[j][1] += uy * push;
      moved++;
    }
    for (let i = 0; i < pos.length; i++) {
      pos[i][0] = Math.min(w - rad[i] - 2, Math.max(rad[i] + 2, pos[i][0]));
      pos[i][1] = Math.min(h - rad[i] - 2, Math.max(rad[i] + 2, pos[i][1]));
    }
    if (!moved) break;
  }
  return { pos, rad };
}

// ---------------------------------------------------------------- the pond
const MAX_CLAIMS = 8, MIN_CLAIMS = 2, PX_PER_DE = 2.2;

/**
 * Mounts the pond into `host` (an element). onClaims(claims, colours) is
 * called whenever a claim, its reach or its colour changes; colours[i] is the
 * mixed sRGB of claim i. Returns { setPicture(img), setClaims(claims), claims,
 * blobs, swap(i, j), reverse(), destroy() }.
 */
export function mountPond(host, { onClaims, onHint = () => {} } = {}) {
  host.innerHTML = `<div class="bp-wrap">
    <canvas class="bp-pond" title="Colour pond"></canvas>
    <div class="bp-pic-col"><canvas class="bp-pic" title="Click a colour in the picture to make it a filament"></canvas>
    <div class="bp-legend"></div></div></div>
    <div class="bp-hint"></div>`;
  const pond = host.querySelector(".bp-pond"), pic = host.querySelector(".bp-pic");
  const hintEl = host.querySelector(".bp-hint"), legend = host.querySelector(".bp-legend");
  let B = null, claims = [], own = [], lay = null, shown = [], hover = -1, drag = null, raf = 0, picData = null;
  const W = () => pond.clientWidth || 300, H = () => pond.clientHeight || 220;

  const hint = (t) => { hintEl.innerHTML = t; onHint(t); };
  const baseHint = () => hint(claims.length
    ? "Click a blob to make it a filament. <b>Drag out</b> from a filament (or scroll on it) to absorb the colours near it. Click a filament again to let it go."
    : "Click a blob to make it a filament.");

  const colours = () => claims.map((c, i) => (c.hex ? null : claimColour(B.blobs, own, i)) || B.blobs[c.seed].rgb);
  const recompute = (tell = true) => {
    own = owners(B.blobs, claims);
    if (tell) onClaims?.(claims, colours());
    drawLegend();
    kick();
  };

  function targetPos(i) {
    const p = lay.pos[i], o = own[i];
    if (o < 0 || claims[o].seed === i) return p;
    const s = lay.pos[claims[o].seed];
    return [p[0] + (s[0] - p[0]) * 0.38, p[1] + (s[1] - p[1]) * 0.38];
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    if (!B || !lay) return;
    let moving = false;
    for (let i = 0; i < B.blobs.length; i++) {
      const t = targetPos(i), p = shown[i];
      const dx = t[0] - p[0], dy = t[1] - p[1];
      if (Math.abs(dx) + Math.abs(dy) > 0.3) { p[0] += dx * 0.22; p[1] += dy * 0.22; moving = true; } else { p[0] = t[0]; p[1] = t[1]; }
    }
    drawPond();
    if (moving) kick();
  }

  function drawPond() {
    const dpr = devicePixelRatio || 1, w = W(), h = H();
    if (pond.width !== Math.round(w * dpr) || pond.height !== Math.round(h * dpr)) { pond.width = Math.round(w * dpr); pond.height = Math.round(h * dpr); }
    const g = pond.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    // the colour wheel faintly behind
    const R0 = Math.min(w, h) / 2 - 4;
    const grad = g.createConicGradient ? g.createConicGradient(0, w / 2, h / 2) : null;
    if (grad) {
      ["#ff4d6d", "#ffd23f", "#3ddc84", "#3ab0ff", "#a06bff", "#ff4d6d"].forEach((c, i, a) => grad.addColorStop(i / (a.length - 1), c));
      g.globalAlpha = 0.07; g.fillStyle = grad; g.beginPath(); g.arc(w / 2, h / 2, R0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
    }
    const cols = colours();
    // tethers from each absorbed blob to its filament
    B.blobs.forEach((b, i) => {
      const o = own[i];
      if (o < 0 || claims[o].seed === i) return;
      const s = shown[claims[o].seed], p = shown[i];
      g.strokeStyle = rgbHex(cols[o]); g.globalAlpha = 0.55; g.lineWidth = 2;
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(s[0], s[1]); g.stroke(); g.globalAlpha = 1;
    });
    // reach ring around a filament being dragged
    if (drag?.grow) {
      const s = shown[claims[drag.ci].seed];
      g.setLineDash([4, 4]); g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.2;
      g.beginPath(); g.arc(s[0], s[1], lay.rad[claims[drag.ci].seed] + claims[drag.ci].reach * PX_PER_DE, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
    }
    // blobs: free ones first, then absorbed, then filaments on top
    const order = B.blobs.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
    function rank(i) { const o = own[i]; return o < 0 ? 0 : claims[o].seed === i ? 2 : 1; }
    for (const i of order) {
      const b = B.blobs[i], p = shown[i], o = own[i], seed = o >= 0 && claims[o].seed === i;
      const r = lay.rad[i] * (o >= 0 && !seed ? 0.82 : 1) * (hover === i ? 1.08 : 1);
      g.fillStyle = rgbHex(b.rgb);
      g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2); g.fill();
      if (seed) {
        g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke();
        g.lineWidth = 2; g.strokeStyle = rgbHex(cols[o]);
        g.beginPath(); g.arc(p[0], p[1], r + 4, 0, Math.PI * 2); g.stroke();
        // its number in the stack
        const tr = 9;
        g.fillStyle = "#111"; g.beginPath(); g.arc(p[0] + r * 0.72, p[1] - r * 0.72, tr, 0, Math.PI * 2); g.fill();
        g.lineWidth = 1.5; g.strokeStyle = "#fff"; g.stroke();
        g.fillStyle = "#fff"; g.font = "bold 11px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(String(o + 1), p[0] + r * 0.72, p[1] - r * 0.72 + 0.5);
      } else if (o >= 0) {
        g.lineWidth = 2; g.strokeStyle = rgbHex(cols[o]); g.stroke();
      } else {
        g.lineWidth = 1; g.strokeStyle = "rgba(255,255,255,.25)"; g.stroke();
      }
    }
  }

  function drawPic() {
    if (!B) return;
    const sc = Math.min(1, 150 / B.mw);
    const cw = Math.round(B.mw * sc), ch = Math.round(B.mh * sc);
    pic.width = B.mw; pic.height = B.mh;
    pic.style.width = cw + "px"; pic.style.height = ch + "px";
    const g = pic.getContext("2d");
    if (!picData) picData = new ImageData(new Uint8ClampedArray(B.mapRgb), B.mw, B.mh);
    // light up the hovered blob (or the filament it belongs to): others dim
    const lit = hover >= 0 ? (own[hover] >= 0 ? new Set(B.blobs.map((_, i) => i).filter((i) => own[i] === own[hover])) : new Set([hover])) : null;
    if (!lit) { g.putImageData(picData, 0, 0); return; }
    const out = new ImageData(B.mw, B.mh), src = B.mapRgb, dst = out.data;
    for (let i = 0, n = B.mw * B.mh; i < n; i++) {
      const on = lit.has(B.map[i]), q = i * 4;
      if (on) { dst[q] = src[q]; dst[q + 1] = src[q + 1]; dst[q + 2] = src[q + 2]; }
      else { const v = (src[q] * 0.2126 + src[q + 1] * 0.7152 + src[q + 2] * 0.0722) * 0.25; dst[q] = dst[q + 1] = dst[q + 2] = v; }
      dst[q + 3] = 255;
    }
    g.putImageData(out, 0, 0);
  }

  function drawLegend() {
    if (!B) return;
    const sh = claimShares(B.blobs, own, claims.length), cols = colours();
    const free = 1 - sh.reduce((a, b) => a + b, 0);
    legend.innerHTML = claims.map((c, i) => `<div><span style="background:${rgbHex(cols[i])}"></span>${i + 1}: ${Math.round(sh[i] * 100)}%</div>`).join("")
      + (free > 0.005 ? `<div class="bp-free"><span></span>free: ${Math.round(free * 100)}%</div>` : "");
  }

  const blobAt = (x, y) => {
    let best = -1, bd = Infinity;
    B.blobs.forEach((_, i) => {
      const p = shown[i], dd = Math.hypot(p[0] - x, p[1] - y) - lay.rad[i];
      if (dd < 4 && dd < bd) { bd = dd; best = i; }
    });
    return best;
  };
  const xy = (e) => { const r = pond.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  // a click on blob i (from the pond or the picture)
  function clickBlob(i) {
    const o = own[i];
    if (o >= 0 && claims[o].seed === i) {
      if (claims.length <= MIN_CLAIMS) { hint(`It takes at least ${MIN_CLAIMS} filaments. Click another blob first, then let this one go.`); return; }
      claims.splice(o, 1);
      recompute();
      hint(`Let filament ${o + 1} go. Its colours float free again.`);
      return;
    }
    if (claims.length >= MAX_CLAIMS) { hint(`That's ${MAX_CLAIMS} filaments, the most. Click a filament's blob to let it go first.`); return; }
    // a new filament, slotted into the stack by lightness (dark at the bottom)
    const L = B.blobs[i].lab[0];
    let at = claims.findIndex((c) => (c.hex ? luma(c.hex) * 100 : B.blobs[c.seed].lab[0]) > L);
    if (at < 0) at = claims.length;
    claims.splice(at, 0, { seed: i, reach: 0 });
    recompute();
    hint(o >= 0 ? `Broke it away as filament ${at + 1}. Drag out from it to absorb its neighbours.` : `Filament ${at + 1}. <b>Drag out</b> from it to absorb the colours near it.`);
  }

  pond.addEventListener("pointerdown", (e) => {
    if (!B) return;
    const [x, y] = xy(e), i = blobAt(x, y);
    if (i < 0) return;
    pond.setPointerCapture(e.pointerId);
    const o = own[i];
    drag = { i, x, y, ci: o >= 0 && claims[o].seed === i ? o : -1, reach0: o >= 0 ? claims[o].reach : 0, grow: false };
  });
  pond.addEventListener("pointermove", (e) => {
    if (!B) return;
    const [x, y] = xy(e);
    if (drag) {
      const dist = Math.hypot(x - drag.x, y - drag.y);
      if (drag.ci >= 0 && (drag.grow || dist > 5)) {
        drag.grow = true;
        const c = claims[drag.ci];
        // reach follows the pointer's distance from the filament's blob
        const s = shown[c.seed];
        c.reach = Math.max(0, (Math.hypot(x - s[0], y - s[1]) - lay.rad[c.seed]) / PX_PER_DE);
        delete c.hex; delete c.presetName;
        recompute();
        const n = own.filter((v, k) => v === drag.ci && k !== c.seed).length;
        hint(`Filament ${drag.ci + 1} absorbs ${n} blob${n === 1 ? "" : "s"} (reach ${c.reach.toFixed(0)}).`);
      }
      return;
    }
    const i = blobAt(x, y);
    if (i !== hover) { hover = i; pond.style.cursor = i >= 0 ? (own[i] >= 0 && claims[own[i]].seed === i ? "grab" : "pointer") : "default"; drawPic(); kick(); }
  });
  const endDrag = () => {
    if (!drag) return;
    const d0 = drag; drag = null;
    if (!d0.grow) clickBlob(d0.i);
    else baseHint();
    kick();
  };
  pond.addEventListener("pointerup", endDrag);
  pond.addEventListener("pointercancel", () => { drag = null; kick(); });
  pond.addEventListener("pointerleave", () => { if (!drag && hover >= 0) { hover = -1; drawPic(); kick(); } });
  pond.addEventListener("wheel", (e) => {
    if (!B) return;
    const [x, y] = xy(e), i = blobAt(x, y), o = i >= 0 ? own[i] : -1;
    if (o < 0 || claims[o].seed !== i) return;
    e.preventDefault();
    const c = claims[o];
    c.reach = Math.max(0, c.reach + (e.deltaY < 0 ? 2 : -2));
    delete c.hex; delete c.presetName;
    recompute();
    const n = own.filter((v, k) => v === o && k !== c.seed).length;
    hint(`Filament ${o + 1} absorbs ${n} blob${n === 1 ? "" : "s"} (reach ${c.reach.toFixed(0)}).`);
  }, { passive: false });

  // the picture: hover lights up the blob under the cursor, click claims it
  const picBlob = (e) => {
    const r = pic.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * B.mw), y = Math.floor(((e.clientY - r.top) / r.height) * B.mh);
    return x < 0 || y < 0 || x >= B.mw || y >= B.mh ? -1 : B.map[y * B.mw + x];
  };
  pic.addEventListener("pointermove", (e) => { if (!B) return; const i = picBlob(e); if (i !== hover) { hover = i; drawPic(); kick(); } });
  pic.addEventListener("pointerleave", () => { hover = -1; if (B) { drawPic(); kick(); } });
  pic.addEventListener("click", (e) => { if (!B) return; const i = picBlob(e); if (i >= 0) clickBlob(i); });

  const ro = typeof ResizeObserver === "function" ? new ResizeObserver(() => { if (B) { relayout(); } }) : null;
  ro?.observe(pond);
  function relayout() {
    lay = pondLayout(B.blobs, W(), H());
    shown = lay.pos.map((p, i) => (shown[i] ? shown[i] : [p[0], p[1]]));
    if (shown.length > lay.pos.length) shown.length = lay.pos.length;
    kick();
  }

  const api = {
    get claims() { return claims; },
    get blobs() { return B?.blobs || []; },
    setPicture(img, k) {
      B = pictureBlobs(img);
      picData = null; shown = [];
      lay = pondLayout(B.blobs, W(), H());
      shown = lay.pos.map((p) => [p[0], p[1]]);
      claims = autoClaims(B.blobs, k);
      drawPic(); recompute(); baseHint();
      return colours();
    },
    /** Filaments that came from elsewhere (presets, a typed colour): each sits on its nearest blob, colour kept. */
    adopt(fils) {
      if (!B) return;
      claims = fils.map((f) => ({ seed: nearestBlob(B.blobs, hexRgb(f.hex)), reach: 0, hex: f.hex }));
      recompute(false); baseHint();
    },
    /** A filament row's colour was set by hand: the claim keeps it until its reach changes. */
    setHex(i, hex) { if (claims[i]) { claims[i].hex = hex; recompute(false); } },
    auto(k) { if (!B) return null; claims = autoClaims(B.blobs, k); recompute(); baseHint(); return colours(); },
    count(k) {
      if (!B || k === claims.length) return;
      if (k < claims.length) {
        // let the smallest go first
        const sh = claimShares(B.blobs, own, claims.length);
        while (claims.length > k) { let m = 0; sh.forEach((v, i) => { if (v < sh[m]) m = i; }); claims.splice(m, 1); sh.splice(m, 1); }
      } else {
        // add the free blobs farthest from every filament
        while (claims.length < k) {
          let best = -1, bv = -1;
          B.blobs.forEach((b, i) => {
            if (claims.some((c) => c.seed === i)) return;
            const v = Math.min(...claims.map((c) => deltaE(b.lab, B.blobs[c.seed].lab))) * Math.pow(b.share, 0.2);
            if (v > bv) { bv = v; best = i; }
          });
          if (best < 0) break;
          const L = B.blobs[best].lab[0];
          let at = claims.findIndex((c) => B.blobs[c.seed].lab[0] > L); if (at < 0) at = claims.length;
          claims.splice(at, 0, { seed: best, reach: 0 });
        }
      }
      recompute();
    },
    swap(i, j) { [claims[i], claims[j]] = [claims[j], claims[i]]; recompute(false); },
    reverse() { claims.reverse(); recompute(false); },
    destroy() { ro?.disconnect(); cancelAnimationFrame(raf); },
  };
  return api;
}

const hexRgb = (hex) => {
  let h = String(hex || "#000").replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const luma = (hex) => { const [r, g, b] = hexRgb(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export const POND_CSS = `.bp-wrap{display:flex;gap:8px;align-items:flex-start;margin:4px 0}
.bp-pond{flex:1;min-width:0;height:230px;border-radius:10px;background:radial-gradient(circle at 50% 50%,#20242c,#14161b);touch-action:none;display:block}
.bp-pic-col{flex:none;width:150px;display:flex;flex-direction:column;gap:6px}
.bp-pic{border-radius:6px;cursor:crosshair;image-rendering:pixelated;display:block;max-width:150px}
.bp-legend{font-size:11px;color:var(--muted,#9aa);display:grid;grid-template-columns:1fr 1fr;gap:2px 6px}
.bp-legend span{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px;vertical-align:-1px;border:1px solid rgba(255,255,255,.35)}
.bp-legend .bp-free span{background:transparent;border-style:dashed}
.bp-hint{font-size:12px;color:var(--muted,#9aa);min-height:2.6em;margin:2px 0 6px}`;

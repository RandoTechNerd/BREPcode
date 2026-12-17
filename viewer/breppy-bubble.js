// Breppy as a bubble: the default look of the front door's guide (breppy.js).
//
// The look is FreeFall's oil bubble (OK-Zoomer-Pointer magnifier.py: goo_path,
// paint_oil, oil_glare, pane_glint), drawn on a small canvas: nearly clear
// glass, bands of thin-film colour hugging the rim, a window-pane glint, a soft
// pink bloom low down and a thin crescent on the far side. The outline is never
// quite round: it breathes, sags a little toward the bottom, wobbles when poked
// and stretches like goo when dragged or flung.
//
// Words never go inside the small bubble: they go in a black-glass capsule
// (breppy.js styles .bp-say for that), the way FreeFall's bubble darkens when
// it has something to say.
//
// Nothing here loads Breppy's boat pictures.

const INK = [6, 8, 12];
const TAU = Math.PI * 2;
const mm = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const reduced = () => mm("(prefers-reduced-motion: reduce)");

// How the bubble carries itself (FreeFall's MOODS, the ones that fit here).
// tint leans the film colours toward (r, g, b) by the 4th number.
export const MOODS = {
  idle:     { tint: null, amp: 0.9, speed: 1.0 },
  thinking: { tint: [255, 170, 90, 0.5], amp: 0.9, speed: 3.2 },    // working something out: warm, moving
  heard:    { tint: [196, 181, 253, 0.35], amp: 0.9, speed: 2.2 },  // perked up
  happy:    { tint: [110, 240, 170, 0.6], amp: 0.9, speed: 2.6 },   // it worked: a little hop
  sad:      { tint: [255, 110, 120, 0.65], amp: 0.5, speed: 0.5 },
};
// Breppy's old face names, mapped onto moods
export const FACE_MOOD = { thinking: "thinking", wink: "happy", laugh: "happy", happy: "happy", starry: "happy",
  surprised: "heard", toot: "heard", hello: "idle", determined: "thinking", sly: "heard" };

/** Thin-film (oil on water) colour for a position 0..1: the cosine palette of the VidShrink / FreeFall bubble. */
export function film(x, alpha = 1, pastel = 0.22, tint = null) {
  let c = [0, 0.33, 0.67].map((o) => 0.5 + 0.5 * Math.cos(TAU * (x + o)));
  if (tint) c = c.map((v, i) => v * (1 - tint[3]) + (tint[i] / 255) * tint[3]);
  const [r, g, b] = c.map((v) => Math.round(255 * (v + (1 - v) * pastel)));
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}
/** The same sweep as CSS colour stops, for the capsule's rim. */
export const filmStops = (n = 12, pastel = 0.3) =>
  Array.from({ length: n + 1 }, (_, i) => `${film(2 * i / n, 1, pastel)} ${(100 * i / n).toFixed(1)}%`).join(", ");

function conic(ctx, cx, cy, phase, alpha, turns, pastel, tint) {
  if (!ctx.createConicGradient) {      // an old browser: a straight sweep looks nearly the same on a thin rim
    const g = ctx.createLinearGradient(cx - 40, cy - 40, cx + 40, cy + 40);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, film(phase + turns * i / 8, alpha, pastel, tint));
    return g;
  }
  const g = ctx.createConicGradient(0, cx, cy);
  for (let i = 0; i <= 24; i++) g.addColorStop(i / 24, film(phase + turns * i / 24, alpha, pastel, tint));
  return g;
}

/** The outline, centred on 0,0 (FreeFall's goo_path): heavier below, never still, ring = the wobble after a poke. */
function gooPath(R, t, amp = 1, ring = 0, lively = 0) {
  const p = new Path2D();
  const fine = 0.004 * (0.4 + 2 * lively);
  for (let i = 0; i <= 72; i++) {
    const th = TAU * i / 72;
    const r = R * (1 + amp * (0.045 * Math.sin(2 * th + 0.8 * t) + 0.028 * Math.sin(3 * th - 1.1 * t)) + fine * Math.sin(5 * th - 1.4 * t));
    let x = r * Math.cos(th);
    const y = r * Math.sin(th);
    if (y > 0) x *= 1 + 0.075 * Math.min(1, y / R);
    const px = x * (1 + 0.06 * ring), py = y * (1 - 0.1 * ring);
    if (i === 0) p.moveTo(px, py); else p.lineTo(px, py);
  }
  p.closePath();
  return p;
}

function paneGlint(ctx, cx, cy, size, alpha) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-10 * Math.PI / 180);
  ctx.transform(1, 0, -0.38, 1, 0, 0);
  const g = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
  g.addColorStop(0, `rgba(255,255,255,${alpha})`);
  g.addColorStop(1, `rgba(255,255,255,${alpha * 0.55})`);
  ctx.fillStyle = g;
  ctx.fillRect(-size * 0.46, -size * 0.45, size * 0.42, size * 0.9);
  ctx.fillRect(size * 0.02, -size * 0.45, size * 0.42, size * 0.9);
  ctx.restore();
}

/**
 * One frame of the bubble at (cx, cy), radius R, in CSS pixels.
 * o: { t, phase, tint, smoke, ring, lively, stretch: { ang, e }, strength, dark }
 */
export function paintBubble(ctx, cx, cy, R, o = {}) {
  const { t = 0, phase = 0, tint = null, smoke = 1, ring = 0, lively = 0, stretch = null, strength = 0.9, amp = 0.9, dark = 0 } = o;
  ctx.save();
  ctx.translate(cx, cy);
  if (stretch && stretch.e > 0.001) {        // flung or dragged: long along the way it goes, thin across
    ctx.rotate(stretch.ang);
    ctx.scale(1 + stretch.e * 0.5, 1 - 0.28 * stretch.e);
    ctx.rotate(-stretch.ang);
  }
  const path = gooPath(R, t, amp, ring, lively);
  // the glass: next to nothing in the middle, a breath of smoke toward the edge so it reads on a white page too
  ctx.save();
  ctx.clip(path);
  if (dark > 0.01) {
    const g = ctx.createRadialGradient(-R * 0.4, -R * 0.5, 0, -R * 0.4, -R * 0.5, R * 2.4);
    g.addColorStop(0, `rgba(30,37,54,${0.93 * dark})`);
    g.addColorStop(1, `rgba(${INK},${0.96 * dark})`);
    ctx.fillStyle = g;
  } else {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 1.08);
    g.addColorStop(0, `rgba(${INK},${(3 + 16 * smoke) / 255})`);
    g.addColorStop(0.62, `rgba(${INK},${(3 + 30 * smoke) / 255})`);
    g.addColorStop(1, `rgba(${INK},${(3 + 84 * smoke) / 255})`);
    ctx.fillStyle = g;
  }
  ctx.fill(path);
  // a thin film: the colour lives in narrow bands at the very edge (stroked inside the clip, so only the inner half shows)
  const base = Math.min(R * 0.62, 20), k = strength * (0.8 + 0.2 * dark);
  for (const [wf, a, ph, turns] of [[1.15, 16, 0, 1], [0.62, 34, 0.31, 2], [0.3, 78, 0.58, 2], [0.11, 180, 0.17, 3]]) {
    ctx.lineWidth = base * wf;
    ctx.strokeStyle = conic(ctx, 0, 0, phase + ph, Math.min(255, a * k * 1.2) / 255, turns, 0, tint);
    ctx.stroke(path);
  }
  ctx.restore();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = `rgba(${INK},${(110 * strength) / 255})`;      // a thin dark line so it still reads on a white page
  ctx.stroke(path);
  ctx.lineWidth = 1.1;
  ctx.strokeStyle = conic(ctx, 0, 0, phase + 0.45, (215 * strength) / 255, 3, 0.3, tint);
  ctx.stroke(path);
  ctx.restore();
  // light on it: the window pane, a soft bloom low down, a crescent on the far side (these do not stretch)
  paneGlint(ctx, cx - R * 0.36, cy - R * 0.4, Math.min(R * 0.46, 46), (205 * strength) / 255);
  const br = Math.min(R * 0.22, 60), bx = cx + R * 0.14, by = cy + R * 0.44;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(1, 0.8);
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, br);
  bloom.addColorStop(0, `rgba(255,214,236,${(58 * strength) / 255})`);
  bloom.addColorStop(1, "rgba(255,214,236,0)");
  ctx.fillStyle = bloom;
  ctx.beginPath(); ctx.arc(0, 0, br, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.74, -30 * Math.PI / 180, 40 * Math.PI / 180);
  ctx.lineWidth = Math.max(1, R * 0.045);
  ctx.lineCap = "round";
  ctx.strokeStyle = `rgba(255,255,255,${(48 * strength) / 255})`;
  ctx.stroke();
}

function fitCanvas(canvas, w, h) {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  }
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/**
 * A live bubble on `canvas` (sized w x h CSS px, bubble radius R in the middle).
 * Returns { mood(name, ms), poke(), drag(dx, dy), release(), hop(), destroy() }.
 */
export function createOrb(canvas, { w = 84, h = 84, R = 27 } = {}) {
  const ctx = fitCanvas(canvas, w, h);
  let moodName = "idle", moodT = 0, ring = 0, raf = 0, dead = false;
  let lag = { x: 0, y: 0 }, held = false, hopAt = -1;
  const t0 = performance.now();
  const still = reduced();
  const frame = (now) => {
    if (dead) return;
    raf = 0;
    if (!canvas.isConnected) { dead = true; return; }
    const s = (now - t0) / 1000, m = MOODS[moodName] || MOODS.idle;
    ring *= 0.94; if (ring < 0.01) ring = 0;
    if (!held) { lag.x *= 0.86; lag.y *= 0.86; }
    const L = Math.hypot(lag.x, lag.y);
    let cy = h / 2 + R * 0.05;
    if (hopAt >= 0) {
      const u = (now - hopAt) / 700;
      if (u >= 1) hopAt = -1; else cy -= Math.min(R * 0.6, 14) * Math.abs(Math.sin(u * Math.PI * 2)) * (1 - u);
    }
    ctx.clearRect(0, 0, w, h);
    paintBubble(ctx, w / 2, cy, R, {
      t: still ? 0 : s * m.speed, amp: m.amp, tint: m.tint,
      phase: s * (moodName === "thinking" ? 0.22 : 0.05 * m.speed),
      ring: ring * Math.sin(ring * 26), lively: ring,
      stretch: L > 0.4 ? { ang: Math.atan2(lag.y, lag.x), e: Math.min(0.6, L / 70) } : null,
    });
    if (!still) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };
  kick();
  return {
    mood(name, ms = 1500) {
      moodName = MOODS[name] ? name : (FACE_MOOD[name] || "idle");
      if (moodName === "happy" && !still) hopAt = performance.now();
      clearTimeout(moodT);
      if (moodName !== "idle") moodT = setTimeout(() => { moodName = "idle"; kick(); }, ms);
      kick();
    },
    poke() { ring = Math.max(ring, 0.8); kick(); },
    hop() { if (!still) hopAt = performance.now(); kick(); },
    // the jelly trails the pointer: dx, dy = how far it just moved
    drag(dx, dy) { held = true; lag.x = Math.max(-60, Math.min(60, lag.x - dx)); lag.y = Math.max(-46, Math.min(46, lag.y - dy)); kick(); },
    release() { held = false; ring = Math.max(ring, 0.6); kick(); },
    destroy() { dead = true; cancelAnimationFrame(raf); clearTimeout(moodT); },
  };
}

/** A still bubble as a picture (header buttons, tips, notes). Cached per size. */
const icons = new Map();
export function orbIcon(px = 40) {
  if (icons.has(px)) return icons.get(px);
  let url = "";
  try {
    const c = document.createElement("canvas");
    const ctx = fitCanvas(c, px, px);
    paintBubble(ctx, px / 2, px / 2, px * 0.42, { t: 1.3, phase: 0.12, strength: 1.05, smoke: 1.4 });
    url = c.toDataURL("image/png");
  } catch { /* no canvas: the caller shows nothing */ }
  icons.set(px, url);
  return url;
}

const ease = (u) => u * u * (3 - 2 * u);
/**
 * The bubble leaves for a button: a squash, then it is flung along an arc,
 * stretched the way it travels, shrinks as it goes, and is swallowed by the
 * button (which gulps) with one iridescent ripple. Resolves when it is in.
 */
export async function flyInto(fromRect, target, { R = 27 } = {}) {
  const to = target?.getBoundingClientRect();
  if (!fromRect || !to || to.width < 2 || reduced()) return;
  const S = 150;                                   // the flying canvas: big enough for the stretch
  const cv = document.createElement("canvas");
  Object.assign(cv.style, { position: "fixed", left: "0", top: "0", zIndex: 2147483002, pointerEvents: "none" });
  const ctx = fitCanvas(cv, S, S);
  document.body.appendChild(cv);
  const x0 = fromRect.left + fromRect.width / 2, y0 = fromRect.top + fromRect.height / 2;
  const x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
  // the arc bows away from the straight line, upward
  const mx = (x0 + x1) / 2 + (y1 - y0) * 0.18, my = Math.min(y0, y1) - Math.min(160, Math.hypot(x1 - x0, y1 - y0) * 0.25);
  const at = (u) => ({ x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1 });
  const rEnd = Math.max(6, Math.min(to.width, to.height) * 0.36);
  const T_SQUASH = 160, T_FLY = 760, T_GULP = 180;
  const t0 = performance.now();
  await new Promise((done) => {
    let prev = at(0);
    const step = (now) => {
      const ms = now - t0, s = ms / 1000;
      ctx.clearRect(0, 0, S, S);
      let p, r = R, stretch = null, ring = 0;
      if (ms < T_SQUASH) {                         // gathering itself: a squash down, like a jump
        p = at(0); const u = ms / T_SQUASH; ring = Math.sin(u * Math.PI) * 0.9;
      } else if (ms < T_SQUASH + T_FLY) {
        const u = ease((ms - T_SQUASH) / T_FLY);
        p = at(u);
        r = R + (rEnd - R) * u;
        const vx = p.x - prev.x, vy = p.y - prev.y, v = Math.hypot(vx, vy);
        stretch = { ang: Math.atan2(vy, vx), e: Math.min(0.6, v / 28) };
      } else if (ms < T_SQUASH + T_FLY + T_GULP) {  // swallowed: it shrinks into the button's middle
        const u = (ms - T_SQUASH - T_FLY) / T_GULP;
        p = at(1); r = rEnd * (1 - u); ring = -0.5 * Math.sin(u * Math.PI);
      } else { cv.remove(); return done(); }
      prev = p;
      cv.style.transform = `translate(${p.x - S / 2}px, ${p.y - S / 2}px)`;
      if (r > 0.5) paintBubble(ctx, S / 2, S / 2, r, { t: s * 2.4, phase: s * 0.3, ring, lively: 0.6, stretch, strength: 1 });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  // the button gulps, and one ripple of film colour runs out from it
  target.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(.94)" }, { transform: "scale(1)" }],
    { duration: 420, easing: "ease-out" });
  const ripple = document.createElement("div");
  const d = Math.max(to.width, to.height) + 8;
  Object.assign(ripple.style, {
    position: "fixed", zIndex: 2147483001, pointerEvents: "none", borderRadius: "50%",
    left: `${x1 - d / 2}px`, top: `${y1 - d / 2}px`, width: `${d}px`, height: `${d}px`,
    background: `conic-gradient(${filmStops(12, 0.3)})`,
    WebkitMask: "radial-gradient(circle, transparent 62%, #000 64%, #000 70%, transparent 72%)",
    mask: "radial-gradient(circle, transparent 62%, #000 64%, #000 70%, transparent 72%)",
  });
  document.body.appendChild(ripple);
  await ripple.animate([{ transform: "scale(.6)", opacity: 0.95 }, { transform: "scale(2.1)", opacity: 0 }],
    { duration: 560, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" }).finished.catch(() => {});
  ripple.remove();
}

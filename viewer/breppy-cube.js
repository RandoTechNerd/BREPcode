// Breppy as the BREPcode cube (Settings > Breppy > Look: "cube", the default).
// The loading cube's colours and teal laser edges, turned a little toward you,
// with a small screen on the front for a face: pixel eyes that blink, a mouth
// that moves while he talks, three dots while he thinks. The same handle as
// the bubble (createOrb in breppy-bubble.js), so breppy.js drives either one.
// Pure CSS 3D transforms: it keeps moving while the kernel blocks the thread.

const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };

const CSS = `
  .bp-cube-host { position: absolute; inset: 0; display: grid; place-items: center; perspective: 600px; pointer-events: none; }
  .bpc-rig { --s: 46px; display: block; position: relative; width: var(--s); height: var(--s); transform-style: preserve-3d;
    transform: translate(var(--bpc-x, 0px), var(--bpc-y, 0px)); transition: transform .25s cubic-bezier(.3,1.4,.5,1); }
  .bpc-rig.idle { animation: bpc-bob 3.2s ease-in-out infinite; }
  .bpc-rig.hop { animation: bpc-hop .7s cubic-bezier(.3,.6,.4,1); }
  .bpc-rig.held { transition: none; }
  .bpc-cube { display: block; position: relative; width: var(--s); height: var(--s); transform-style: preserve-3d;
    transform: rotateX(calc(-14deg + var(--bpc-rx, 0deg))) rotateY(calc(-26deg + var(--bpc-ry, 0deg))); transition: transform .3s cubic-bezier(.3,1.4,.5,1); }
  .bpc-rig.held .bpc-cube { transition: transform .08s linear; }
  .bpc-rig.poke .bpc-cube { animation: bpc-poke .5s ease-out; }
  .bpc-f { position: absolute; inset: 0; border: 2px solid #578a8d; display: grid; place-items: center;
    font: 700 17px Arial, sans-serif; color: rgba(255,255,255,.18); overflow: hidden; }
  .bpc-front { background: #0d1118; transform: translateZ(calc(var(--s) / 2)); }
  .bpc-back { background: #31263e; transform: rotateY(180deg) translateZ(calc(var(--s) / 2)); }
  .bpc-right { background: #2b2b40; transform: rotateY(90deg) translateZ(calc(var(--s) / 2)); }
  .bpc-left { background: #2b2b40; transform: rotateY(-90deg) translateZ(calc(var(--s) / 2)); }
  .bpc-top { background: #4a3652; transform: rotateX(90deg) translateZ(calc(var(--s) / 2)); }
  .bpc-bottom { background: #4a3652; transform: rotateX(-90deg) translateZ(calc(var(--s) / 2)); }
  .bpc-scr { position: absolute; inset: 10%; border-radius: 10%; background: #0f1a1d; box-shadow: inset 0 0 8px rgba(87,138,141,.6); }
  .bpc-eye { position: absolute; top: 24%; width: 16%; height: 26%; border-radius: 18%; background: #7fe3dd; box-shadow: 0 0 6px #7fe3dd;
    animation: bpc-blink 4.2s infinite; transition: height .15s, top .15s, border-radius .15s; }
  .bpc-eye.l { left: 22%; } .bpc-eye.r { right: 22%; }
  .bpc-mouth { position: absolute; left: 36%; width: 28%; height: 7%; top: 64%; border-radius: 3px; background: #7fe3dd; box-shadow: 0 0 6px #7fe3dd; transition: all .15s; }
  .bpc-dots { position: absolute; left: 0; right: 0; top: 40%; display: none; justify-content: center; gap: 9%; }
  .bpc-dots i { width: 12%; aspect-ratio: 1; background: #7fe3dd; border-radius: 20%; animation: bpc-dot .9s infinite; }
  .bpc-dots i:nth-child(2) { animation-delay: .15s; } .bpc-dots i:nth-child(3) { animation-delay: .3s; }
  .bpc-shadow { position: absolute; left: 50%; bottom: 6px; width: 44px; height: 9px; margin-left: -22px; border-radius: 50%;
    background: radial-gradient(rgba(0,0,0,.55), transparent 70%); }
  /* moods */
  .bp-cube-host.m-thinking .bpc-eye, .bp-cube-host.m-thinking .bpc-mouth { display: none; }
  .bp-cube-host.m-thinking .bpc-dots { display: flex; }
  .bp-cube-host.m-happy .bpc-eye { height: 12%; top: 30%; border-radius: 50% 50% 0 0; animation: none; }
  .bp-cube-host.m-happy .bpc-mouth { height: 12%; border-radius: 0 0 8px 8px; }
  .bp-cube-host.m-heard .bpc-eye { height: 32%; top: 20%; animation: none; }
  .bp-cube-host.m-heard .bpc-mouth { left: 44%; width: 12%; height: 12%; border-radius: 50%; }
  .bp-cube-host.m-sad .bpc-eye { height: 10%; top: 36%; animation: none; }
  .bp-cube-host.m-sad .bpc-mouth { top: 70%; }
  .bp-cube-host.talking .bpc-mouth { animation: bpc-talk .3s infinite; }
  @keyframes bpc-blink { 0%, 93%, 100% { transform: scaleY(1); } 96% { transform: scaleY(.1); } }
  @keyframes bpc-dot { 50% { transform: translateY(-3px); opacity: .5; } }
  @keyframes bpc-talk { 0%, 100% { height: 7%; } 50% { height: 18%; top: 60%; } }
  @keyframes bpc-bob { 50% { translate: 0 -4px; } }
  @keyframes bpc-hop { 30% { translate: 0 -16px; } 60% { translate: 0 0; scale: 1.1 .9; } 80% { scale: 1; } }
  @keyframes bpc-poke { 30% { rotate: z -10deg; } 60% { rotate: z 6deg; } }
  /* the capsule's edge in the cube's teal, not the bubble's oil film */
  .bp-mini.bp-bub.bp-cubelook .bp-say::before { background: linear-gradient(135deg, #7fe3dd, #578a8d 50%, #4a3652); }
  .bp-mini.bp-bub.bp-cubelook .bp-say b { color: #9fe8e2; }
  .bp-mini.bp-bub.bp-cubelook .bp-say::after { display: none; }
  @media (prefers-reduced-motion: reduce) {
    .bpc-rig, .bpc-rig *, .bp-cube-host * { animation: none !important; }
  }`;

export function cubeStyle() {
  if (document.getElementById("breppy-cube-css")) return;
  const s = document.createElement("style");
  s.id = "breppy-cube-css";
  s.textContent = CSS;
  document.head.appendChild(s);
}

const FACES = `<span class="bpc-scr"></span><i class="bpc-eye l"></i><i class="bpc-eye r"></i><i class="bpc-mouth"></i><span class="bpc-dots"><i></i><i></i><i></i></span>`;
export const cubeMarkup = () =>
  `<span class="bpc-rig idle"><span class="bpc-cube">`
  + `<span class="bpc-f bpc-front">${FACES}</span><span class="bpc-f bpc-right">X</span><span class="bpc-f bpc-top">Z</span>`
  + `<span class="bpc-f bpc-left"></span><span class="bpc-f bpc-back"></span><span class="bpc-f bpc-bottom"></span>`
  + `</span></span>`;

// Breppy's old face names, mapped onto the cube's moods
const MOOD = { thinking: "thinking", determined: "thinking", wink: "happy", laugh: "happy", happy: "happy", starry: "happy",
  surprised: "heard", toot: "heard", sly: "heard", heard: "heard", sad: "sad", hello: "idle", idle: "idle" };

/**
 * A live cube inside `host` (the bubble's slot). Same handle as createOrb:
 * { mood(name, ms), poke(), drag(dx, dy), release(), hop(), talk(ms), destroy() }.
 */
export function createCube(host) {
  cubeStyle();
  host.classList.add("bp-cube-host");
  host.innerHTML = `${cubeMarkup()}<span class="bpc-shadow"></span>`;
  const rig = host.querySelector(".bpc-rig");
  let moodT = 0, talkT = 0, lagX = 0, lagY = 0;
  const still = reduced();
  const setMood = (m) => { for (const c of [...host.classList]) if (c.startsWith("m-")) host.classList.remove(c); if (m !== "idle") host.classList.add(`m-${m}`); };
  const replay = (cls) => { if (still) return; rig.classList.remove(cls); void rig.offsetWidth; rig.classList.add(cls); };
  rig.addEventListener("animationend", (e) => { if (e.animationName === "bpc-hop") rig.classList.remove("hop"); });
  host.addEventListener("animationend", (e) => { if (e.animationName === "bpc-poke") rig.classList.remove("poke"); });
  const tilt = () => {
    host.style.setProperty("--bpc-ry", `${Math.max(-40, Math.min(40, -lagX * 0.8))}deg`);
    host.style.setProperty("--bpc-rx", `${Math.max(-30, Math.min(30, lagY * 0.8))}deg`);
  };
  return {
    mood(name, ms = 1500) {
      const m = MOOD[name] || "idle";
      setMood(m);
      if (m === "happy") replay("hop");
      clearTimeout(moodT);
      if (m !== "idle") moodT = setTimeout(() => setMood("idle"), ms);
    },
    poke() { replay("poke"); },
    hop() { replay("hop"); },
    talk(ms = 1600) {
      if (still) return;
      host.classList.add("talking");
      clearTimeout(talkT);
      talkT = setTimeout(() => host.classList.remove("talking"), ms);
    },
    // he leans the way he is dragged
    drag(dx, dy) {
      rig.classList.add("held");
      lagX = Math.max(-50, Math.min(50, lagX * 0.7 + dx * 2));
      lagY = Math.max(-40, Math.min(40, lagY * 0.7 + dy * 2));
      tilt();
    },
    release() { rig.classList.remove("held"); lagX = lagY = 0; tilt(); replay("poke"); },
    destroy() { clearTimeout(moodT); clearTimeout(talkT); },
  };
}

/** A still cube with his screen face, as a picture (header buttons, tips, notes). */
let iconUrl = "";
export function cubeIcon() {
  if (iconUrl) return iconUrl;
  // front face: origin (4,13), across (24,3), down (0,22); the right face and top follow it
  const T = "#578a8d", G = "#7fe3dd";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">`
    + `<path d="M4 13 L12 8 L36 11 L28 16 Z" fill="#4a3652" stroke="${T}" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<path d="M28 16 L36 11 L36 33 L28 38 Z" fill="#2b2b40" stroke="${T}" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<path d="M4 13 L28 16 L28 38 L4 35 Z" fill="#0d1118" stroke="${T}" stroke-width="1.4" stroke-linejoin="round"/>`
    + `<g transform="matrix(24 3 0 22 4 13)">`
    + `<rect x=".1" y=".1" width=".8" height=".8" rx=".08" fill="#0f1a1d"/>`
    + `<rect x=".22" y=".24" width=".16" height=".26" rx=".04" fill="${G}"/>`
    + `<rect x=".62" y=".24" width=".16" height=".26" rx=".04" fill="${G}"/>`
    + `<rect x=".36" y=".64" width=".28" height=".08" rx=".03" fill="${G}"/></g></svg>`;
  iconUrl = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  return iconUrl;
}

/**
 * He leaves for a button: a little crouch, a spinning arc, and he shrinks into
 * the button, which gulps, with one teal ring running out from it.
 */
export async function flyInto(fromRect, target) {
  const to = target?.getBoundingClientRect();
  if (!fromRect || !to || to.width < 2 || reduced()) return;
  cubeStyle();
  const el = document.createElement("div");
  el.className = "bp-cube-host";
  Object.assign(el.style, { position: "fixed", inset: "auto", left: "0", top: "0", width: "84px", height: "84px", zIndex: 2147483002 });
  el.innerHTML = cubeMarkup();
  el.querySelector(".bpc-rig").classList.remove("idle");
  document.body.appendChild(el);
  const x0 = fromRect.left + fromRect.width / 2, y0 = fromRect.top + fromRect.height / 2;
  const x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
  const mx = (x0 + x1) / 2 + (y1 - y0) * 0.18, my = Math.min(y0, y1) - Math.min(160, Math.hypot(x1 - x0, y1 - y0) * 0.25);
  const at = (u) => ({ x: (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, y: (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1 });
  const end = Math.max(0.12, Math.min(to.width, to.height) / 70);
  const frames = [];
  frames.push({ offset: 0, transform: `translate(${x0 - 42}px, ${y0 - 42}px) scale(1)` });
  frames.push({ offset: 0.15, transform: `translate(${x0 - 42}px, ${y0 - 38}px) scale(1.1, .85)` });
  for (let i = 1; i <= 10; i++) {
    const u = i / 10, p = at(u);
    frames.push({ offset: 0.15 + 0.7 * u, transform: `translate(${p.x - 42}px, ${p.y - 42}px) rotate(${-360 * u}deg) scale(${1 + (end - 1) * u})` });
  }
  frames.push({ offset: 1, transform: `translate(${x1 - 42}px, ${y1 - 42}px) rotate(-360deg) scale(0)` });
  await el.animate(frames, { duration: 1100, easing: "linear", fill: "forwards" }).finished.catch(() => {});
  el.remove();
  target.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.22)" }, { transform: "scale(.94)" }, { transform: "scale(1)" }],
    { duration: 420, easing: "ease-out" });
  const ring = document.createElement("div");
  const d = Math.max(to.width, to.height) + 8;
  Object.assign(ring.style, {
    position: "fixed", zIndex: 2147483001, pointerEvents: "none", borderRadius: "6px", border: "2px solid #7fe3dd",
    boxShadow: "0 0 8px #578a8d", left: `${x1 - d / 2}px`, top: `${y1 - d / 2}px`, width: `${d}px`, height: `${d}px`,
  });
  document.body.appendChild(ring);
  await ring.animate([{ transform: "scale(.6) rotate(0)", opacity: 0.95 }, { transform: "scale(2) rotate(45deg)", opacity: 0 }],
    { duration: 560, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" }).finished.catch(() => {});
  ring.remove();
}

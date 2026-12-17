// Breppy the Benchy's boat-only moves: the whirlpool he leaves by and the
// rocket easter egg. Split out of breppy.js so the default bubble look never
// downloads them; breppy.js imports this only when Settings > Breppy > Look is
// "Breppy the Benchy (boat)".

const mm = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const reduced = () => mm("(prefers-reduced-motion: reduce)");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const visible = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width < 2 || r.height < 2 ? null : r;
};

// Three Archimedean arms (r grows with the angle), drawn once as SVG paths:
// water blue to teal, thinner toward the eye, which is a small dark disc.
function spiralSVG() {
  const arms = [];
  const cols = ["#3cc8bd", "#5a86e2", "#9fe7f0"];
  for (let k = 0; k < 3; k++) {
    let d = "";
    for (let i = 0; i <= 60; i++) {
      const t = i / 60, a = k * (2 * Math.PI / 3) + t * Math.PI * 3.4, r = 5 + 51 * t;
      d += `${i ? "L" : "M"}${(60 + r * Math.cos(a)).toFixed(1)} ${(60 + r * Math.sin(a)).toFixed(1)}`;
    }
    arms.push(`<path d="${d}" fill="none" stroke="${cols[k]}" stroke-width="${5 - k}" stroke-linecap="round" opacity=".9"/>`);
  }
  return `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56" fill="rgba(40,110,200,.18)"/>${arms.join("")}<circle cx="60" cy="60" r="7" fill="#0b1220"/></svg>`;
}

/** He is sucked down a drawn whirlpool into `target` (the Assistant button). face = his picture's URL. */
export async function whirlpool(boatEl, target, face) {
  const to = visible(target);
  const from = boatEl?.getBoundingClientRect();
  if (!to || !from || reduced()) return;
  const cx = to.left + to.width / 2, cy = to.top + to.height / 2;
  const vortex = document.createElement("div");
  vortex.className = "bp-vortex";
  vortex.innerHTML = spiralSVG();
  vortex.style.left = `${cx}px`; vortex.style.top = `${cy}px`;
  const fly = document.createElement("div");
  fly.className = "bp-flyer";
  fly.innerHTML = `<img src="${face}" alt="">`;
  Object.assign(fly.style, { width: `${from.width}px`, height: `${from.height}px`, margin: `${-from.height / 2}px 0 0 ${-from.width / 2}px` });
  document.body.append(vortex, fly);
  boatEl.style.visibility = "hidden";
  vortex.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 350, fill: "forwards", easing: "ease-out" });
  // a spiral in: the radius shrinks as the angle winds up, the boat spins and shrinks
  const x0 = from.left + from.width / 2, y0 = from.top + from.height / 2;
  const dx = x0 - cx, dy = y0 - cy, r0 = Math.hypot(dx, dy), a0 = Math.atan2(dy, dx);
  const frames = [];
  const N = 28;
  for (let i = 0; i <= N; i++) {
    const u = i / N, e = u * u * (3 - 2 * u);
    const r = r0 * (1 - e), a = a0 + e * Math.PI * 3.2;
    frames.push({ transform: `translate(${cx + r * Math.cos(a)}px, ${cy + r * Math.sin(a)}px) rotate(${e * 900}deg) scale(${1 - 0.94 * e})`, opacity: u > 0.92 ? 0.3 : 1 });
  }
  fly.style.left = "0"; fly.style.top = "0";
  await sleep(220);
  await fly.animate(frames, { duration: 1500, easing: "cubic-bezier(.35,.1,.6,1)", fill: "forwards" }).finished.catch(() => {});
  fly.remove();
  await vortex.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(.1)", opacity: 0 }], { duration: 300, fill: "forwards" }).finished.catch(() => {});
  vortex.remove();
}

// The easter egg: a 9 s see-through clip (viewer/breppy/launch.webm, ~0.5 MB,
// fetched only now). Tilt, the rocket builds and extends twice, launch past
// the Earth, the nose (Breppy) pops off, tumbles and parachutes home. Skipped
// for reduced motion and where VP9-with-alpha does not play (Safari).
let launching = false;
export function launch({ asset, face, say }) {
  const v = document.createElement("video");
  const ok = v.canPlayType('video/webm; codecs="vp9"');
  const boat = document.querySelector(".bp-mini .bp-boat");
  if (reduced() || !ok || launching) { say("Rocket's in the shop today. Ask me something else!"); return; }
  launching = true;
  Object.assign(v, { src: `${asset}launch.webm`, muted: true, playsInline: true, autoplay: true });
  v.setAttribute("aria-hidden", "true");
  const size = Math.min(innerWidth, innerHeight, 640) * 0.9;
  Object.assign(v.style, { position: "fixed", zIndex: 9020, left: `${(innerWidth - size) / 2}px`, top: `${(innerHeight - size) / 2}px`,
    width: `${size}px`, height: `${size}px`, pointerEvents: "none" });
  if (boat) boat.style.visibility = "hidden";
  say("<b>3, 2, 1...</b>");
  face?.("laugh", 1000);
  document.body.appendChild(v);
  const done = () => {
    v.remove();
    launching = false;
    if (boat) boat.style.visibility = "";
    say("Made it back! What shall we make?");
  };
  v.addEventListener("ended", done, { once: true });
  v.addEventListener("error", done, { once: true });
  setTimeout(() => { if (v.isConnected) done(); }, 12000);
}

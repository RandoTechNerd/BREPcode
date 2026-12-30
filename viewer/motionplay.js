// Play a model that moves: the bar under the model with a play button.
//
// The code already says where everything is at any angle (src/motion.js), so
// playing runs the code again and carries the finished meshes to where it puts
// them (at every third degree or so, once: in between the parts are turned
// smoothly from one to the next, and the second time round costs nothing). Nothing is rebuilt and nothing is written: the code
// keeps its own value, an export is always the model as the code has it, and
// any edit puts the parts back first. "Keep" is the one button that writes.
//
// A model whose parts change shape with the dial cannot be carried. When the
// GPU preview can draw it (ctx.showSdf) that plays instead; otherwise the
// parts that move do, and the bar says how many are drawn as they were.
//
// ctx: { THREE, modelGroup, host, evaluate(src) -> tree, getCode, setParam,
//        obstacles() -> elements the bar must not sit under,
//        showSdf(tree) -> bool, hideSdf(), onPose(away, light), wake(ms), setStatus,
//        carrier (viewer/carrier.js), check(), clip() }

import { bodiesOf, poseOf, animationDials, dialAt, shownValue, sampleStep } from "../src/motion.js";
import { findParams, applyParam, formatNumber } from "./params.js";

const PLAY = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 1.8v10.4L12 7z" fill="currentColor"/></svg>';
const PAUSE = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 2h3v10H3zM8 2h3v10H8z" fill="currentColor"/></svg>';
const SPEEDS = [0.25, 0.5, 1, 2];

export function createMotion(ctx) {
  const { THREE, modelGroup } = ctx;
  let dials = [], dial = null;
  let bodies = null, owner = new Map(), src = "";       // the model on screen
  let value = 0, playing = false, posed = false, speed = 1;
  let phase = 0, from = 0, last = 0, cost = 0, raf = 0, pace = 0;
  let samples = new Map(), wraps = null;                // poses already worked out, and does a full turn come back to the start?
  let state = { moving: 0, changing: 0, how: "" };

  // ---- the bar ---------------------------------------------------------
  const bar = document.createElement("div");
  bar.id = "motion-bar";
  bar.hidden = true;
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Animation");
  bar.innerHTML = `<button id="motion-play" class="mo-play" title="Play the motion" aria-label="Play">${PLAY}</button>
    <span class="mo-mid"><span class="mo-top"><select id="motion-dial" title="Which motion to play" hidden></select><span class="mo-name"></span><output class="mo-val"></output></span>
    <input type="range" id="motion-slider" aria-label="Animation" title="Drag to move the parts. The code does not change until you press Keep." /></span>
    <button id="motion-speed" class="mo-btn" title="Playing speed">1x</button>
    <button id="motion-keep" class="mo-btn" title="Write this position into the code" disabled>Keep</button>
    <button id="motion-home" class="mo-btn" title="Put the parts back where the code has them" disabled>Reset</button>
    <button id="motion-check" class="mo-btn" title="Is the hinge snug, locked together and not fused, and does anything hit on the way?">Check</button>
    <button id="motion-clip" class="mo-btn" title="Save a video or GIF of the motion">Clip</button>
    <span class="mo-note" role="status" hidden></span>`;
  ctx.host.appendChild(bar);
  const q = (s) => bar.querySelector(s);
  const playBtn = q("#motion-play"), slider = q("#motion-slider"), pick = q("#motion-dial"), note = q(".mo-note");

  let told = "", face = "";
  const unit = () => (dial?.unit === "°" ? "°" : dial?.unit ? ` ${dial.unit}` : "");
  function paint() {
    const off = !dial || !bodies;
    if (bar.hidden !== off) { bar.hidden = off; settle(); }
    if (!dial) return;
    const v = shownValue(dial, value);
    if (document.activeElement !== slider || playing) slider.value = v;
    q(".mo-val").textContent = `${dial.step >= 1 ? Math.round(v) : v.toFixed(1)}${unit()}`;
    if (face !== String(playing)) {         // not sixty times a second
      face = String(playing);
      playBtn.innerHTML = playing ? PAUSE : PLAY;
      playBtn.title = playing ? "Pause" : "Play the motion";
      playBtn.setAttribute("aria-label", playing ? "Pause" : "Play");
    }
    q("#motion-keep").disabled = !posed || playing;
    q("#motion-home").disabled = !posed;
    q("#motion-speed").textContent = `${speed}x`;
    const say = state.how === "still" ? "Nothing moves when this dial turns."
      : state.how === "part" ? `${state.changing} part${state.changing === 1 ? " changes" : "s change"} shape here and ${state.changing === 1 ? "is" : "are"} drawn as built.`
      : state.how === "none" ? "This model can't be played: its parts change with the dial." : told;
    if (note.textContent !== say) { note.textContent = say; note.hidden = !say; settle(); }
  }

  // The windows and the dock move about, so the bar takes the widest free
  // stretch along the bottom, or above the dock's buttons when that is wider.
  // Too narrow for a slider, it is the play button alone.
  const FULL = 300, WIDE = 560, MINI = 58;
  function settle() {
    if (bar.hidden) return;
    const W = innerWidth, H = innerHeight;
    const boxes = [...(ctx.obstacles?.() || [])].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const gapAt = (bottom, tall) => {
      const top = H - bottom - tall, hit = boxes.filter((r) => r.bottom > top - 6 && r.top < H - bottom + 6).sort((a, b) => a.left - b.left);
      let x = 0, best = { from: 0, w: 0 };
      for (const r of [...hit, { left: W, right: W }]) { if (r.left - x > best.w) best = { from: x, w: r.left - x }; x = Math.max(x, r.right); }
      return { ...best, bottom };
    };
    const rows = [20, 84, 120].map((b) => gapAt(b, bar.classList.contains("mini") ? 62 : Math.max(62, Math.min(150, bar.offsetHeight))));
    const row = rows.find((r) => r.w >= WIDE + 28) || rows.find((r) => r.w >= FULL + 20) || rows.reduce((a, b) => (b.w > a.w + 20 ? b : a));
    const mini = row.w < FULL + 20;
    const w = mini ? MINI : Math.min(WIDE, row.w - 28);
    bar.classList.toggle("mini", mini);
    bar.style.width = `${w}px`;
    bar.style.bottom = `${row.bottom}px`;
    bar.style.left = `${Math.max(4, Math.min(W - w - 4, row.from + (row.w - w) / 2))}px`;
  }
  setInterval(settle, 400);
  addEventListener("resize", settle);

  // ---- posing ------------------------------------------------------------
  // Explode moves a mesh by its position too, so a pose is kept beside it and
  // the two are added (viewer/assemblyview.js applyExplode calls place()).
  const S = new THREE.Vector3(), ZERO = new THREE.Vector3(), LEVEL = new THREE.Quaternion();
  const split = (moves) => moves.map((M) => { if (!M) return null; const p = new THREE.Vector3(), q = new THREE.Quaternion(); M.decompose(p, q, S); return { p, q }; });
  function place(mesh, offset) {
    const k = owner.get(mesh.userData.featureId);
    const at = posed && k !== undefined ? state.at?.[k] : null;
    mesh.quaternion.copy(at ? at.q : LEVEL);
    mesh.position.copy(at ? at.p : ZERO);
    if (offset) mesh.position.add(offset);
  }
  function placeAll() {
    if (playing && ctx.carrier?.on) {       // only what is drawn; the rest catch up when it stops
      for (const m of ctx.carrier.reps()) place(m, m.userData.explodeOffset);
      ctx.carrier.sync();
      ctx.onPose?.(posed, true);
      ctx.wake?.(250);
      return;
    }
    for (const m of modelGroup.children) if (m.isMesh) place(m, m.userData.explodeOffset);
    modelGroup.updateMatrixWorld(true);
    ctx.carrier?.sync();
    ctx.onPose?.(posed, false);
    ctx.wake?.(250);
  }

  function pose(v) {
    if (!dial || !bodies) return null;
    const t0 = performance.now();
    value = v;
    let tree;
    try { tree = ctx.evaluate(applyParam(src, dial.name, v)); }
    catch (e) { stop(); state = { moving: 0, changing: 0, how: "none", error: String(e?.message || e) }; paint(); return state; }
    const p = poseOf(bodies, tree);
    const drawn = (!p || p.changing) && !!ctx.showSdf?.(tree);
    if (!drawn) ctx.hideSdf?.();
    state = {
      at: drawn || !p ? null : split(p.moves), moving: p?.moving || 0, changing: p ? p.changing : bodies.length,
      how: drawn ? "preview" : !p || (p.changing && p.changing === bodies.length) ? "none" : p.changing ? "part" : p.moving ? "rigid" : state.how === "rigid" || posed ? state.how : "",
    };
    posed = true;
    placeAll();
    cost = performance.now() - t0;
    paint();
    return state;
  }

  // ---- between the samples ------------------------------------------------
  function sample(k) {
    if (samples.has(k)) return samples.get(k);
    const v = dial.min + k * sampleStep(dial);
    let s = null;
    try {
      const p = poseOf(bodies, ctx.evaluate(applyParam(src, dial.name, dial.loop ? v : Math.min(dial.max, v))));
      if (p && !p.changing) s = { at: split(p.moves), moving: p.moving };
    } catch { /* played the plain way, which says what is wrong */ }
    if (samples.size > 4000) samples.clear();
    samples.set(k, s);
    return s;
  }
  const close = (a, b) => a.at.every((x, i) => x.p.distanceTo(b.at[i].p) < 0.01 && 1 - Math.abs(x.q.dot(b.at[i].q)) < 1e-7);
  // Where every body is at v, without running the code when both neighbours
  // are known. null: this model has to be posed one frame at a time.
  function between(v) {
    const st = sampleStep(dial), turn = Math.round((dial.max - dial.min) / st);
    if (dial.loop && wraps === null) { const a = sample(0), b = sample(turn); wraps = !!(a && b && close(a, b)); }
    let u = (v - dial.min) / st;
    if (wraps) u = ((u % turn) + turn) % turn;
    const k = Math.floor(u), f = u - k, A = sample(k), B = f > 1e-6 ? sample(k + 1) : A;
    if (!A || !B) return null;
    return { moving: Math.max(A.moving, B.moving), at: A.at.map((a, i) => {
      const b = B.at[i];
      // a jump (a pawl dropping, an if in the code) is not smeared over
      if (a === b || Math.abs(a.q.dot(b.q)) < 0.95) return f < 0.5 ? a : b;
      return { p: a.p.clone().lerp(b.p, f), q: a.q.clone().slerp(b.q, f) };
    }) };
  }
  function glideTo(v) {
    const t0 = performance.now(), s = between(v);
    if (!s) return false;
    ctx.hideSdf?.();
    value = v; posed = true;
    state = { at: s.at, moving: s.moving, changing: 0, how: s.moving || state.how === "rigid" ? "rigid" : "" };
    placeAll();
    cost = performance.now() - t0;
    paint();
    return true;
  }

  function tick(now) {
    if (!playing) return;
    raf = requestAnimationFrame(tick);
    // posed one frame at a time, a heavy model gets fewer frames, never a frozen page
    if (last && !state.at && now - last < cost * 1.5) return;
    // a tab in the background stops drawing; it does not skip ahead
    const dt = Math.min(0.1, last ? (now - last) / 1000 : 0);
    pace += (speed - pace) * Math.min(1, dt * 7);          // it eases up to speed
    phase += dt * pace;
    last = now;
    const v = dialAt(dial, phase, from);
    if (!glideTo(v)) { ctx.carrier?.stop("play"); pose(v); if (state.how === "none") stop(); }
    // work out the next one in the time left over, so no frame has to do two
    else if (samples.size < 4000) sample(Math.floor(((wraps ? shownValue(dial, v) : v) - dial.min) / sampleStep(dial)) + 2);
  }

  function play() {
    if (!dial || !bodies) return false;
    if (playing) return true;
    // start from where it stands, unless a swing already stands at its end
    from = value; phase = 0; last = 0; pace = 0; playing = true; told = "";
    ctx.carrier?.start("play");
    raf = requestAnimationFrame(tick);
    paint();
    return true;
  }
  function stop() {
    const was = playing;
    playing = false;
    cancelAnimationFrame(raf);
    if (was) { placeAll(); ctx.carrier?.stop("play"); }
    paint();
  }
  // back to where the code has everything
  function home() {
    if (playing) stop();
    if (!posed) return;
    posed = false;
    value = dial ? dial.value : 0;
    state = { moving: 0, changing: 0, how: "" };
    ctx.hideSdf?.();
    placeAll();
    paint();
  }

  // ---- the model ---------------------------------------------------------
  // After every build: the tree that was built, compile()'s bodies, its code.
  function update(tree, list, code) {
    const was = dial?.name;
    home();
    stop();
    state = { moving: 0, changing: 0, how: "" };
    told = ""; samples = new Map(); wraps = null;
    src = code;
    owner = new Map();
    bodies = null;
    dials = [];
    try { dials = animationDials(findParams(code)); } catch { /* code nobody can read has no dials */ }
    dial = dials.find((d) => d.name === was) || dials[0] || null;
    if (dial && Array.isArray(list)) {
      try {
        const b = bodiesOf(tree);
        if (b.length === list.length) { bodies = b; list.forEach((x, k) => { for (const id of x.ids) owner.set(id, k); }); }
      } catch { /* a tree that cannot be read is simply not played */ }
    }
    pick.hidden = dials.length < 2;
    q(".mo-name").hidden = dials.length > 1;
    pick.replaceChildren(...dials.map((d) => new Option(d.label, d.name, false, d === dial)));
    dress();
    paint();
  }
  function dress() {
    if (!dial) return;
    value = dial.value;
    slider.min = dial.min; slider.max = dial.max; slider.step = dial.unit === "°" ? 1 : Math.min(dial.step || 1, (dial.max - dial.min) / 100);
    slider.value = dial.value;
    q(".mo-name").textContent = dial.note ? tidy(dial.note) : dial.label;
  }
  const tidy = (s) => { const t = String(s).replace(/,?\s*(in )?degrees?\b/i, "").replace(/,?\s*animate( this)?\b/i, "").trim() || dial.label; return t.charAt(0).toUpperCase() + t.slice(1); };
  function choose(name) {
    const d = dials.find((x) => x.name === name);
    if (!d || d === dial) return !!d;
    home();
    dial = d; samples = new Map(); wraps = null; told = "";
    pick.value = name;
    dress();
    paint();
    return true;
  }

  playBtn.addEventListener("click", () => (playing ? stop() : play()));
  slider.addEventListener("input", () => {
    if (playing) stop();
    // a planet carrier is on its third turn: the dial moves within that turn
    const turn = dial.loop ? Math.floor((value - dial.min) / (dial.max - dial.min)) * (dial.max - dial.min) : 0;
    const onEnd = dial.loop && value > dial.min && (value - dial.min) % (dial.max - dial.min) === 0;
    pose(+slider.value + (onEnd ? turn - (dial.max - dial.min) : turn));
  });
  pick.addEventListener("change", () => choose(pick.value));
  q("#motion-speed").addEventListener("click", () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; paint(); });
  q("#motion-home").addEventListener("click", home);
  q("#motion-check").addEventListener("click", () => ctx.check?.());
  q("#motion-clip").addEventListener("click", (e) => ctx.clip?.(e.currentTarget));
  q("#motion-keep").addEventListener("click", () => {
    const v = +formatNumber(shownValue(dial, value).toFixed(2)), name = dial.name;
    home();
    ctx.setParam(name, v);
  });

  return {
    update, play, stop, home, pose, place, choose,
    get posed() { return posed; }, get playing() { return playing; }, get dials() { return dials; }, get dial() { return dial; },
    get value() { return dial ? shownValue(dial, value) : null; }, get ready() { return !!(dial && bodies); }, get state() { return state; },
    get frameMs() { return cost; }, get bodies() { return bodies; }, 
    movesAt: (v) => poseOf(bodies, ctx.evaluate(applyParam(src, dial.name, v))),
    ownerOf: (fid) => owner.get(fid),
    // for a clip: stand at v by the quick way when there is one
    stand: (v) => glideTo(v) || !!pose(v)?.at,
    get wraps() { if (dial?.loop && wraps === null) between(dial.min); return !!wraps; },
    // how many turns until everything is back where it began (a hand crank geared
    // 4 to 1 takes four), so a clip can loop; 1 when it never is within `most`
    turnsToRepeat(most = 4) {
      if (!dial?.loop) return 1;
      const turn = Math.round((dial.max - dial.min) / sampleStep(dial)), a = sample(0);
      for (let n = 1; a && n <= most; n++) { const b = sample(turn * n); if (b && close(a, b)) return n; }
      return 1;
    },
    tell(s) { told = s || ""; paint(); },
  };
}

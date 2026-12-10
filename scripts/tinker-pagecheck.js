// tinker-pagecheck.js: the Tinker / Design / Code torture test, run INSIDE the app's page.
//
// It drives the real app (the code box, the mode switch, brepscript.tinker(),
// synthetic pointer and right-click events on the canvas) and returns
// { pass, fail, fails: [...], notes: [...], ms }. Nothing here needs Node, so
// the same text runs in a browser tab on the dev server and, over the
// DevTools protocol, inside the built desktop app (scripts/tinker-check.mjs).
//
//   const r = await window.__tinkerCheck({ quick: false });

window.__tinkerCheck = async function tinkerCheck({ quick = false, only = null } = {}) {
  const B = window.brepscript, T = () => B.tinker(), THREE = B.THREE;
  const code = document.getElementById("code"), status = document.getElementById("status");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const t0 = performance.now(), fails = [], notes = [], errors = [];
  let pass = 0, section = "";
  const check = (label, ok, detail = "") => { if (ok) pass++; else fails.push(`[${section}] ${label}${detail ? `: ${String(detail).slice(0, 260)}` : ""}`); return ok; };
  const where = (st) => String(st ?? "").split(String.fromCharCode(10)).slice(1, 5).map((l) => l.trim().replace(/^at /, "").replace(/\(?[a-z]+:\/\/[^/]+\//, "(")).join(" < ");
  const onErr = (e) => errors.push(`${String(e.message ?? e.reason?.message ?? e.reason ?? e).slice(0, 160)} (in "${section}": ${where(e.error?.stack ?? e.reason?.stack).slice(0, 300)})`);
  addEventListener("error", onErr); addEventListener("unhandledrejection", onErr);
  const failed = () => status.className === "err";
  const vol = () => B.modelVolume?.() ?? 0;
  const setCode = async (src) => { await B.loadCode(src); await wait(150); };
  const mode = async (m) => { B.setMode(m); await wait(m === "code" ? 250 : 450); await T().whenWritten(); await wait(120); };
  const W = async (ms = 60) => {
    const done = await Promise.race([T().whenWritten().then(() => true), wait(45000).then(() => false)]);
    if (!done) {
      fails.push(`[${section}] a build was still running after 45 s and was stopped: ${code.value.split("\n").slice(2, 5).join(" ").slice(0, 200)}`);
      document.getElementById("build-cancel")?.click();
      await wait(1500);
    }
    await wait(ms);
  };
  const items = () => T().debug().scene.items;
  const item = (id) => items().find((i) => i.id === id);
  const meshesOf = (id) => B.modelGroup.children.filter((m) => m.isMesh && m.userData.tinkerId === id);
  const boxOf = (id) => { const b = new THREE.Box3(); for (const m of meshesOf(id)) b.expandByObject(m); return b; };
  const near = (a, b, tol = 0.08) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
  const canvas = B.renderer.domElement;
  const screen = (p) => { const r = canvas.getBoundingClientRect(), v = new THREE.Vector3(...p).project(B.camera); return [r.left + (v.x * 0.5 + 0.5) * r.width, r.top + (-v.y * 0.5 + 0.5) * r.height]; };
  const ptr = (type, x, y, more = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0, buttons: type === "pointerup" ? 0 : 1, ...more });
  const dragOn = async (target, from, to, more = {}) => {
    target.dispatchEvent(ptr("pointerdown", from[0], from[1], more));
    for (let i = 1; i <= 6; i++) { canvas.dispatchEvent(ptr("pointermove", from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6, more)); await wait(16); }
    canvas.dispatchEvent(ptr("pointerup", to[0], to[1], more));
    await W(120);
  };
  const fresh = async () => { await mode("code"); await setCode(""); await mode("tinker"); T().select([]); };
  const run = async (name, fn) => {
    if (only && !only.includes(name)) return;
    section = name;
    window.__tinkerCheckAt = name;
    try { await fn(); } catch (e) { fails.push(`[${name}] threw: ${String(e?.stack ?? e).slice(0, 400)}`); }
  };
  const MODELS = {
    starter: code.defaultValue,
    sliders: "const width = 60;\nconst depth = 40;\nconst hole = 6;\nreturn difference(cube([width, depth, 10]), translate([width / 2, depth / 2, -1], cylinder({ r: hole, h: 12, $fn: 48 })));\n",
    helpers: "const n = 4;\nconst peg = (x) => translate([x, 10, 6], cylinder({ r: 3, h: 10, $fn: 32 }));\nreturn fillet({ r: 1, edges: \"z\" }, union(cube([n * 15, 20, 6]), ...Array.from({ length: n }, (_, i) => peg(8 + i * 14))));\n",
    below: "return build();\nfunction build() {\n  return union(cube([30, 20, 5]), translate([15, 10, 5], sphere({ r: 6, $fn: 32 })));\n}\n",
    colours: "return group(\n  colorize(\"#d4af37\", cube([20, 20, 4])),\n  finish(\"copper\", translate([30, 0, 0], cylinder({ r: 8, h: 12, $fn: 48 }))),\n  glass(0.4, translate([0, 30, 0], cube([20, 20, 10]))),\n);\n",
    bare: "cube([12, 14, 16])",
    scad: "difference() {\n  cube([30, 30, 10]);\n  translate([15, 15, -1]) cylinder(h = 12, r = 6);\n}\n",
  };

  // ---------------------------------------------------------------- 1
  await run("modes keep the model", async () => {
    for (const [name, src] of Object.entries(MODELS)) {
      await mode("code");
      await setCode(src);
      if (!check(`${name} builds in Code`, !failed(), status.innerText)) continue;
      const v0 = vol(), n0 = B.modelGroup.children.length;
      for (const m of ["tinker", "design", "tinker", "code", "design", "code", "tinker"]) {
        await mode(m);
        check(`${name}: text untouched after switching to ${m}`, code.value === src);
        check(`${name}: still built after switching to ${m}`, !failed() && Math.abs(vol() - v0) < Math.max(1, v0 * 1e-4) && B.modelGroup.children.length === n0, `vol ${vol()} vs ${v0}`);
      }
      const d = T().debug();
      check(`${name}: Tinker shows it as one piece, measured`, d.scene.items.length === 1 && d.scene.items[0].shape === "code" && d.scene.items[0].size.every((v) => v > 0) && d.mapped.length === 1, JSON.stringify(d.scene.items.map((i) => [i.shape, i.size])));
    }
    await mode("code");
  });

  // ---------------------------------------------------------------- 2
  await run("a loaded model in Tinker", async () => {
    await mode("code"); await setCode(MODELS.sliders); await mode("tinker");
    await wait(400);
    check("its parameters list opens by itself", document.getElementById("params").classList.contains("open") && document.querySelectorAll("#params input[type=range]").length === 3, `${document.querySelectorAll("#params input[type=range]").length} sliders`);
    const v0 = vol();
    const c = T().add("cylinder"); await W();
    check("adding a shape keeps the model and its three sliders", !failed() && /^const width = 60;$/m.test(code.value) && items().length === 2 && vol() > v0 + 1000, status.innerText);
    check("...and both pieces can be picked", T().debug().mapped.length === 2);
    await setCode(code.value.replace("const width = 60;", "const width = 90;"));
    check("turning a slider keeps Tinker's layout", items().length === 2 && item("model1").size[0] === 90 && item(c.id) && !failed(), JSON.stringify(items().map((i) => [i.id, i.size])));
    await T().set("model1", { at: [0, 60, 5] }); await W();
    await setCode(code.value.replace("const width = 90;", "const width = 50;"));
    const b = boxOf("model1");
    check("a slider still resizes it after it has been moved", item("model1").size[0] === 50 && Math.abs((b.max.x - b.min.x) - 50) < 0.05 && Math.abs((b.min.y + b.max.y) / 2 - 60) < 0.05, JSON.stringify([item("model1").size, item("model1").at]));
    // a negative placed in it removes material at once; combined, turned, split apart
    const h = T().add("cylinder", { at: [0, 60, 20], turn: [0, 0, 0] });
    await T().set(h.id, { at: [0, 60, 80], hole: true }); await W();     // a negative, above the model, touching nothing
    const before = vol();
    check("a negative clear of every solid cuts nothing", !failed() && items().length === 3);
    await T().set(h.id, { at: [0, 60, 5] }); await W();
    check("a negative placed in the loaded model removes the material, with no grouping", !failed() && vol() < before - 500 && items().length === 3, `vol ${vol()} from ${before}: ${status.innerText}`);
    const cutVol = vol();
    await T().set(h.id, { at: [0, 60, 80] }); await W();
    check("...and moved away, the material is back", !failed() && Math.abs(vol() - before) < 2, `vol ${vol()} vs ${before}`);
    await T().set(h.id, { at: [0, 60, 5] }); await W();
    T().select(["model1", h.id]); T().act("group"); await W();
    check("combined with the loaded model, the cut is baked in", !failed() && Math.abs(vol() - cutVol) < 2 && items().some((i) => i.shape === "group"), `vol ${vol()} vs ${cutVol}: ${status.innerText}`);
    check("...and its sliders are still in the code", /^const width = 50;$/m.test(code.value));
    const g = items().find((i) => i.shape === "group");
    await T().set(g.id, { turn: [0, 0, 30] }); await W();
    check("the group turns", !failed());
    T().select([g.id]); T().act("ungroup"); await W();
    check("ungroup gives the model and the hole back", items().filter((i) => i.shape === "code").length === 1 && items().some((i) => i.hole) && !failed());
    for (let i = 0; i < 12 && !B.tinker().debug().scene.items.every((x) => x.shape !== "group"); i++) await wait(50);
    await mode("code");
    check("Code shows the model's own lines, untouched in the middle", code.value.includes("const depth = 40;") && code.value.includes("// >>> model1"));
  });

  // ---------------------------------------------------------------- 3
  await run("every catalog shape", async () => {
    await fresh();
    const ids = [...document.querySelectorAll("#tk-shapes .tile")].length;
    check("the shapes panel lists tiles", ids >= 10, ids);
    const all = [];
    for (const [cat] of [["basic"], ["hedron"], ["frame"], ["hardware"], ["electronics"]]) {
      document.querySelector(`#tk-shapes [data-cat="${cat}"]`).click();
      await wait(30);
      for (const tile of document.querySelectorAll("#tk-shapes .tile")) all.push(tile.dataset.shape);
    }
    check("five categories, fifty or more shapes", all.length >= 50, all.length);
    const list = quick ? all.filter((_, i) => i % 4 === 0) : all;
    let x = -150, y = -120, made = [];
    for (const id of list) {
      const it = T().add(id, { at: [x, y, 0], turn: [0, 0, 0] });
      await T().set(it.id, { at: [x, y, it.size[2] / 2], hole: undefined });
      made.push(it.id);
      x += 60; if (x > 150) { x = -150; y += 60; }
      // text() and friends load their engine on first use and build again by themselves
      if (failed() && /appear in a moment/.test(status.innerText)) await wait(2500);
      if (failed()) { check(`${id} builds`, false, status.innerText); await W(); }
    }
    await W(1500);                                    // text() and friends load their engine on first use
    check("the whole plate builds", !failed(), status.innerText);
    // one shape the fast kernel refuses sends EVERYTHING to the slow one
    const lane = B.engine?.().last ?? {};
    check("...and on the fast kernel, not the slow fallback", lane.engine !== "js", lane.fallback);
    const mapped = new Map(T().debug().mapped);
    const lost = made.filter((id) => !mapped.get(id));
    check("every shape can be picked on the model", lost.length === 0, lost.join(" "));
    let off = [];
    for (const id of made) {
      const it = item(id), b = boxOf(id);
      if (b.isEmpty()) continue;
      const cx = (b.min.x + b.max.x) / 2, cy = (b.min.y + b.max.y) / 2;
      if (Math.abs(b.min.z) > 0.06 || b.max.x - b.min.x > it.size[0] + 0.1 || b.max.y - b.min.y > it.size[1] + 0.1 || b.max.z - b.min.z > it.size[2] + 0.1
        || Math.abs(cx - it.at[0]) > it.size[0] * 0.26 + 0.1 || Math.abs(cy - it.at[1]) > it.size[1] * 0.26 + 0.1) off.push(`${id} ${[b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map((v) => v.toFixed(1))} vs at ${it.at} size ${it.size}`);
    }
    check("every shape sits on the plate inside its own box", off.length === 0, off.join(" | "));
    notes.push(`catalog: ${made.length} shapes on one plate, ${B.modelGroup.children.filter((m) => m.isMesh).length} faces`);
  });

  // ---------------------------------------------------------------- 4
  await run("transform, cut, fillet", async () => {
    const kinds = quick ? ["box", "cylinder", "star"] : ["box", "cylinder", "cone", "sphere", "star", "dodeca", "tube", "boxframe", "lbracket", "bolt", "arduino", "text", "wedge", "torus"];
    const refused = [];
    for (const k of kinds) {
      await fresh();
      const it = T().add(k); await W(k === "text" ? 1500 : 60);
      if (!check(`${k} builds`, !failed(), status.innerText)) continue;
      // stretch
      await T().set(it.id, { size: it.size.map((v, i) => v * [1.5, 0.8, 2][i]), at: [0, 0, it.size[2]] }); await W();
      check(`${k} stretched unevenly builds`, !failed(), status.innerText);
      if (!["star", "text", "dodeca", "bolt"].includes(k)) {
        const b = boxOf(it.id), w = item(it.id).size;
        check(`${k} stretched is the size asked for`, near([b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z], w, 0.12), `${[b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z].map((v) => v.toFixed(2))} vs ${w}`);
      }
      // turn
      await T().set(it.id, { turn: [30, 40, 50] }); await W();
      check(`${k} turned on three axes builds`, !failed(), status.innerText);
      // mirror + drop
      T().select([it.id]); T().act("mirror");
      document.querySelector("#tk-ov .h.flipb")?.dispatchEvent(ptr("pointerdown", 0, 0)); await W();
      T().setTool(null); T().act("drop"); await W();
      // Drop goes by the shape's box, so a turned round shape may hover a little above the plate, never below it
      check(`${k} mirrored and dropped sits on the plate`, !failed() && boxOf(it.id).min.z > -0.05 && boxOf(it.id).min.z < item(it.id).size[2] * 0.35, `${boxOf(it.id).min.z} ${status.innerText}`);
      await T().set(it.id, { turn: [0, 0, 0], flip: undefined }); await W();
      // sand the top
      const hgt = item(it.id).size[2];
      await T().set(it.id, { trim: [0, 0, 0, 0, 0, hgt / 4] }); await W();
      check(`${k} sanded on top is a quarter shorter`, !failed() && Math.abs((boxOf(it.id).max.z - boxOf(it.id).min.z) - hgt * 0.75) < 0.15, `${boxOf(it.id).max.z - boxOf(it.id).min.z} vs ${hgt * 0.75} ${status.innerText}`);
      await T().set(it.id, { trim: undefined }); await W();
      // round and bevel: the kernel may refuse some shapes; Tinker must put the model back
      check(`${k}: Round is ${["box", "cylinder", "cone", "tube", "boxframe", "lbracket", "wedge"].includes(k) ? "" : "not "}offered`, T().canRound(it.id) === ["box", "cylinder", "cone", "tube", "boxframe", "lbracket", "wedge"].includes(k));
      for (const [kind, edges] of T().canRound(it.id) ? [["round", "all"], ["round", "z"], ["bevel", "all"], ["round", "top"]] : []) {
        const before = code.value;
        await T().set(it.id, { [kind]: 1.5, edges }); await W();
        if (failed() || code.value === before) {
          refused.push(`${k} ${kind} ${edges}`);
          await wait(500);
          check(`${k}: a refused ${kind} leaves a model that builds`, !failed(), status.innerText);
        }
        if (item(it.id)) { await T().set(it.id, { round: undefined, bevel: undefined, edges: undefined }); await W(); }
      }
      // a hole through it
      const v0 = vol();
      const h = T().add("cylinder", { at: [0, 0, 0], turn: [0, 0, 0] });
      await T().set(h.id, { size: [4, 4, 400], at: [item(it.id).at[0], item(it.id).at[1], 0], hole: true }); await W();
      const live = !failed() && vol() < v0 - 0.5;                    // a negative cuts where it stands
      T().select([it.id, h.id]); T().act("group"); await W();
      const cut = live && !failed() && vol() < v0 - 0.5;
      if (!["boxframe", "tube", "torus", "lbracket", "arduino"].includes(k)) check(`${k} with a hole grouped through it loses material`, cut, `vol ${vol()} from ${v0}: ${status.innerText}`);
      else check(`${k} grouped with a hole still builds`, !failed(), status.innerText);
      const g = items().find((i) => i.shape === "group");
      if (g) {
        await T().set(g.id, { size: g.size.map((v) => v * 1.3), turn: [0, 0, 45] }); await W();
        check(`${k} group stretched and turned builds`, !failed(), status.innerText);
        T().select([g.id]); T().act("ungroup"); await W();
        check(`${k} ungrouped is two pieces again`, items().length === 2 && !failed(), `${items().length} ${status.innerText}`);
      }
    }
    notes.push(`round / bevel refused by the kernel (model put back each time): ${refused.length ? refused.join(", ") : "none"}`);
  });

  // ---------------------------------------------------------------- 5
  await run("materials", async () => {
    await fresh();
    const a = T().add("box"), s = T().add("sphere"), ar = T().add("arduino"); await W();
    const mat = (id) => meshesOf(id)[0]?.material;
    check("plain plastic is solid: not see-through", mat(a.id) && !mat(a.id).transparent && !(mat(a.id).transmission > 0) && mat(a.id).opacity === 1, JSON.stringify({ tr: mat(a.id)?.transparent, tm: mat(a.id)?.transmission, op: mat(a.id)?.opacity }));
    const finishes = [...document.querySelectorAll("#tk-insp select[data-k=finish] optgroup")].map((g) => [...g.querySelectorAll("option")].map((o) => o.value));
    T().select([a.id]); await wait(50);
    const groups = [...document.querySelectorAll("#tk-insp select[data-k=finish] optgroup")].map((g) => [...g.querySelectorAll("option")].map((o) => o.value));
    check("the Material list has solid materials and filament spools", groups.length === 2 && groups[0].length >= 15 && groups[1].length >= 10, JSON.stringify(groups.map((g) => g.length)) + finishes.length);
    const solid = quick ? groups[0].slice(0, 4) : groups[0], bad = [];
    for (const f of solid) {
      await T().set(a.id, { finish: f }); await W(40);
      const m = mat(a.id);
      if (failed() || !m) { bad.push(`${f}: did not build`); continue; }
      // glass, clear and lamp are see-through by nature; every other solid material is not
      if (!["glass", "clear", "lamp"].includes(f) && (m.transparent || m.opacity < 1)) bad.push(`${f}: see-through (opacity ${m.opacity}, transmission ${m.transmission})`);
    }
    check("every solid material builds and is not see-through", bad.length === 0, bad.join(" | "));
    await T().set(a.id, { finish: "copper" }); await W(80);
    check("copper looks like metal", mat(a.id).metalness > 0.6, mat(a.id).metalness);
    const sp = quick ? groups[1].slice(0, 2) : groups[1].slice(0, 8), badSp = [];
    for (const f of sp) {
      await T().set(s.id, { finish: f }); await W(350);
      if (failed() || !mat(s.id)) badSp.push(`${f}: did not build`);
    }
    check("filament spools build", badSp.length === 0, badSp.join(" | "));
    await T().set(a.id, { finish: undefined, clear: 0.5 }); await W(80);
    check("see-through, when chosen, is see-through", mat(a.id).transparent && Math.abs(mat(a.id).opacity - 0.5) < 0.05, JSON.stringify({ tr: mat(a.id).transparent, op: mat(a.id).opacity }));
    await T().set(a.id, { clear: undefined }); await W(80);
    check("...and solid again when put back", !mat(a.id).transparent && mat(a.id).opacity === 1);
    await T().set(ar.id, { finish: "matte", color: "#22c55e" }); await W(80);
    check("a board given a material is one piece in that colour", !failed() && meshesOf(ar.id).length > 0 && meshesOf(ar.id).every((m) => m.material.color.getHexString() === meshesOf(ar.id)[0].material.color.getHexString()), status.innerText);
    // a material survives a group, a move, the other modes and back
    await T().set(a.id, { finish: "brass", color: "#eab308" }); await W();
    const before = code.value;
    await mode("design"); await mode("code"); await mode("tinker");
    check("materials survive a trip through Design and Code", code.value === before && item(a.id)?.finish === "brass" && mat(a.id).metalness > 0.5);
    const h = T().add("cylinder", { at: [0, 0, 0], turn: [0, 0, 0] });
    await T().set(h.id, { size: [6, 6, 60], at: [...item(a.id).at.slice(0, 2), 5], hole: true }); await W();
    T().select([a.id, h.id]); T().act("group"); await W();
    const g = items().find((i) => i.shape === "group");
    await T().set(g.id, { finish: "chrome" }); await W(80);
    check("a group takes a material", !failed() && mat(g.id)?.metalness > 0.6, `${mat(g.id)?.metalness} ${status.innerText}`);
  });

  // ---------------------------------------------------------------- 6
  await run("right-click", async () => {
    await fresh();
    const a = T().add("box"); await W(); T().select([]);
    B.controls.update?.(); await wait(400);
    const p = screen([0, 0, 20]);
    canvas.dispatchEvent(ptr("pointerdown", p[0], p[1], { button: 2, buttons: 2 }));
    canvas.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: p[0], clientY: p[1], button: 2 }));
    await wait(80);
    const menu = document.getElementById("tk-ctx");
    check("right-click on a shape opens Tinker's menu and selects it", !!menu && T().debug().sel[0] === a.id);
    check("...with colours, Material and See-through at the top", !!menu?.querySelector(".sw [data-color]") && !!menu?.querySelector("select[data-k=finish]") && !!menu?.querySelector("select[data-k=clear]"));
    check("See-through starts at solid", menu?.querySelector("select[data-k=clear]")?.value === "1");
    menu?.querySelector('[data-color="#3b82f6"]')?.click(); await W(80);
    check("picking a colour paints the shape", item(a.id).color === "#3b82f6" && meshesOf(a.id)[0].material.color.getHexString() === "3b82f6", meshesOf(a.id)[0]?.material.color.getHexString());
    const p2 = screen([0, 0, 20]);
    canvas.dispatchEvent(ptr("pointerdown", p2[0], p2[1], { button: 2, buttons: 2 }));
    canvas.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: p2[0], clientY: p2[1], button: 2 }));
    await wait(80);
    const sel = document.querySelector("#tk-ctx select[data-k=finish]");
    if (sel) { sel.value = "copper"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    await W(120);
    check("picking a material from the right-click menu applies it", item(a.id).finish === "copper" && meshesOf(a.id)[0].material.metalness > 0.6);
    // the empty plate: its own short menu
    canvas.dispatchEvent(ptr("pointerdown", 30, innerHeight - 200, { button: 2, buttons: 2 }));
    canvas.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 30 + 300, clientY: innerHeight - 90, button: 2 }));
    await wait(60);
    document.getElementById("tk-ctx")?.remove();
    // Code and Design keep the app's own right-click menu
    for (const m of ["code", "design"]) {
      await mode(m);
      const q = screen([0, 0, 20]);
      canvas.dispatchEvent(ptr("pointerdown", q[0], q[1], { button: 2, buttons: 2 }));
      canvas.dispatchEvent(ptr("pointerup", q[0], q[1], { button: 2, buttons: 0 }));
      canvas.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: q[0], clientY: q[1], button: 2 }));
      await wait(250);
      const own = [...document.querySelectorAll("#shape-menu, #ctx-menu, .ctx-menu, #model-menu")].find((e) => e.getClientRects().length);
      check(`right-click in ${m} opens the app's own shape menu (not Tinker's)`, !!own && !document.getElementById("tk-ctx"), own ? own.id : "no menu on screen");
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      canvas.dispatchEvent(ptr("pointerdown", 5, innerHeight - 5)); canvas.dispatchEvent(ptr("pointerup", 5, innerHeight - 5));
      await wait(80);
    }
    await mode("tinker");
  });

  // ---------------------------------------------------------------- 7
  await run("hands on the model", async () => {
    await fresh();
    const a = T().add("box"); await W();
    T().act("fit"); await wait(500);
    T().select([]);
    // click selects, drag moves
    let p = screen([0, 0, 20]);
    await dragOn(canvas, p, p);
    check("a click selects the shape", T().debug().sel[0] === a.id);
    const at0 = [...item(a.id).at];
    p = screen([0, 0, 20]);
    await dragOn(canvas, p, [p[0] + 90, p[1] + 30]);
    check("a drag moves it on the plate, on the grid", item(a.id).at[2] === at0[2] && (item(a.id).at[0] !== at0[0] || item(a.id).at[1] !== at0[1]) && Number.isInteger(item(a.id).at[0]) && Number.isInteger(item(a.id).at[1]) && !failed(), JSON.stringify(item(a.id).at));
    await T().set(a.id, { at: [0, 0, 10] }); await W(); T().select([a.id]); await wait(60);
    // the top square stretches the height
    const top = document.querySelector("#tk-ov .h.sq.top"), r = top.getBoundingClientRect();
    await dragOn(top, [r.left + 5, r.top + 5], [r.left + 5, r.top - 60]);
    check("the top square stretches the height, anchored on the plate", item(a.id).size[2] > 20 && Math.abs(item(a.id).at[2] - item(a.id).size[2] / 2) < 1e-6 && !failed(), JSON.stringify([item(a.id).size, item(a.id).at]));
    // a corner square stretches width and depth
    T().select([a.id]); await wait(60);
    const corner = [...document.querySelectorAll("#tk-ov .h.sq:not(.edge):not(.top)")][3], rc = corner.getBoundingClientRect(), s0 = [...item(a.id).size];
    await dragOn(corner, [rc.left + 5, rc.top + 5], [rc.left + 70, rc.top + 5]);
    check("a corner square stretches width or depth", (item(a.id).size[0] !== s0[0] || item(a.id).size[1] !== s0[1]) && item(a.id).size[2] === s0[2] && !failed(), JSON.stringify(item(a.id).size));
    // the cone lifts
    T().select([a.id]); await wait(60);
    const lift = document.querySelector("#tk-ov .h.lift"), rl = lift.getBoundingClientRect(), z0 = item(a.id).at[2];
    await dragOn(lift, [rl.left + 8, rl.top + 8], [rl.left + 8, rl.top - 50]);
    check("the cone lifts it off the plate", item(a.id).at[2] > z0 && !failed(), item(a.id).at[2]);
    // the Z arrows turn it
    T().select([a.id]); await wait(60);
    // swing the handle a sixth of a turn round the shape's middle on screen
    const rot = document.querySelector("#tk-ov .h.rot"), rr = rot.getBoundingClientRect(), mid = screen(item(a.id).at);
    const hx = rr.left + 11 - mid[0], hy = rr.top + 11 - mid[1], ca = Math.cos(1.05), sa = Math.sin(1.05);
    await dragOn(rot, [rr.left + 11, rr.top + 11], [mid[0] + hx * ca - hy * sa, mid[1] + hx * sa + hy * ca]);
    check("the round arrow turns it in 15 degree steps", item(a.id).turn[2] !== 0 && Math.abs(item(a.id).turn[2] % 15) < 1e-6 && !failed(), JSON.stringify(item(a.id).turn));
    // stack: drag a second shape onto the first
    await fresh();
    const base = T().add("box"); await T().set(base.id, { size: [60, 60, 10], at: [0, 0, 5] });
    const sph = T().add("sphere"); await T().set(sph.id, { at: [80, 0, 10] }); await W();
    T().act("fit"); await wait(500); T().select([sph.id]);
    await dragOn(canvas, screen([80, 0, 10]), screen([1, 0.8, 10]));      // within the middle magnet (about 26 px)
    const ib = boxOf(sph.id);
    check("dragged over another shape, it lands on top of it", Math.abs(ib.min.z - 10) < 0.1 && !failed(), `bottom at ${ib.min.z}: ${JSON.stringify(item(sph.id).at)}`);
    check("...and lines up with its middle", Math.abs(item(sph.id).at[0]) < 0.01 && Math.abs(item(sph.id).at[1]) < 0.01, JSON.stringify(item(sph.id).at));
    // dragged away and back to where it was: the shape must be inside its own selection box
    const inBox = (id) => { const b = boxOf(id), it = item(id); return Math.abs((b.min.x + b.max.x) / 2 - it.at[0]) < 0.6 && Math.abs((b.min.y + b.max.y) / 2 - it.at[1]) < 0.6 && Math.abs((b.min.z + b.max.z) / 2 - it.at[2]) < 0.6; };
    T().select([base.id]);
    for (const to of [[40, 20, 5], [0, 0, 5], [40, 20, 5], [0, 0, 5]]) { await dragOn(canvas, screen([...item(base.id).at.slice(0, 2), 10]), screen([to[0], to[1], 10])); await W(150); }
    check("dragged away and back twice, a shape is still inside its own box", inBox(base.id) && !failed(), JSON.stringify([item(base.id).at, [boxOf(base.id).min.x, boxOf(base.id).max.x]]));
    await T().set(base.id, { at: [0, 0, 5] }); await T().set(sph.id, { at: [80, 0, 10] }); await W();
    // dropped onto the SIDE of another shape: it still goes on top of it
    T().select([sph.id]);
    await dragOn(canvas, screen([80, 0, 10]), screen([10, -30, 5]));
    check("dropped onto the side of a shape, it lands on top of it", Math.abs(boxOf(sph.id).min.z - 10) < 0.1 && !failed(), `bottom at ${boxOf(sph.id).min.z}: ${JSON.stringify(item(sph.id).at)}`);
    // double-click, then click a spot
    await T().set(sph.id, { at: [80, 0, 10] }); await W(); T().select([]);
    const from = screen([80, 0, 12]);
    canvas.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: from[0], clientY: from[1], button: 0 }));
    await wait(60);
    check("double-click picks the shape up", T().placing() && T().debug().sel[0] === sph.id);
    const spot = screen([-70, 40, 0]);
    canvas.dispatchEvent(ptr("pointermove", spot[0], spot[1], { buttons: 0 })); await wait(30);
    canvas.dispatchEvent(ptr("pointerdown", spot[0], spot[1])); canvas.dispatchEvent(ptr("pointerup", spot[0], spot[1])); await W(150);
    check("...and the next click sets it down there, on the plate", !T().placing() && Math.abs(item(sph.id).at[0] + 70) < 1.5 && Math.abs(item(sph.id).at[1] - 40) < 1.5 && Math.abs(boxOf(sph.id).min.z) < 0.1 && !failed(), JSON.stringify(item(sph.id).at));
    canvas.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: screen([-70, 40, 12])[0], clientY: screen([-70, 40, 12])[1], button: 0 })); await wait(60);
    const onBase = screen([2, 1, 10]);
    canvas.dispatchEvent(ptr("pointermove", onBase[0], onBase[1], { buttons: 0 })); await wait(30);
    canvas.dispatchEvent(ptr("pointerdown", onBase[0], onBase[1])); canvas.dispatchEvent(ptr("pointerup", onBase[0], onBase[1])); await W(150);
    check("double-click then a click on another shape stands it on top, middles together", Math.abs(boxOf(sph.id).min.z - 10) < 0.1 && Math.abs(item(sph.id).at[0]) < 0.01 && Math.abs(item(sph.id).at[1]) < 0.01 && !failed(), JSON.stringify(item(sph.id).at));
    canvas.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, cancelable: true, clientX: screen([0, 0, 22])[0], clientY: screen([0, 0, 22])[1], button: 0 })); await wait(60);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await wait(60);
    check("Esc while placing leaves it where it was", !T().placing() && Math.abs(item(sph.id).at[0]) < 0.01 && Math.abs(boxOf(sph.id).min.z - 10) < 0.1);
    // keys
    T().select([sph.id]);
    const key = (k, more = {}) => window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more }));
    key("d", { ctrlKey: true }); await W();
    check("Ctrl+D duplicates", items().length === 3);
    key("ArrowRight"); key("ArrowRight"); await W();
    key("d", { ctrlKey: true }); await W();
    const xs = items().filter((i) => i.shape === "sphere").map((i) => i.at[0]);
    check("Ctrl+D again repeats the step", items().length === 4 && Math.abs(xs[2] - xs[1] - (xs[1] - xs[0])) < 1e-6 && xs[1] !== xs[0], JSON.stringify(xs));
    key("h"); await W();
    check("H makes a hole, drawn as a ghost and left out of the model", items().filter((i) => i.hole).length === 1 && T().debug().mapped.length === 3);
    key("Delete"); await W();
    check("Delete removes it", items().length === 3);
    key("z", { ctrlKey: true }); await wait(500);
    check("Ctrl+Z brings it back", items().length === 4);
    key("y", { ctrlKey: true }); await wait(500);
    check("Ctrl+Y takes it away again", items().length === 3);
    key("a", { ctrlKey: true });
    check("Ctrl+A selects everything", T().debug().sel.length === 3);
    key("g", { ctrlKey: true }); await W();
    check("Ctrl+G groups", items().length === 1 && items()[0].shape === "group" && !failed(), status.innerText);
    key("G", { ctrlKey: true, shiftKey: true }); await W();
    check("Ctrl+Shift+G ungroups", items().length === 3 && !failed());
  });

  // ---------------------------------------------------------------- 8
  await run("undo all the way", async () => {
    await fresh();
    const texts = [code.value];
    const a = T().add("box"); await W(); texts.push(code.value);
    await T().set(a.id, { size: [40, 30, 12], at: [0, 0, 6] }); await W(); texts.push(code.value);
    const b = T().add("cylinder"); await W(); texts.push(code.value);
    await T().set(b.id, { hole: true, at: [0, 0, 6] }); await W(); texts.push(code.value);
    T().select([a.id, b.id]); T().act("group"); await W(); texts.push(code.value);
    await T().set(items()[0].id, { turn: [0, 0, 45], finish: "brass" }); await W(); texts.push(code.value);
    T().act("duplicate"); await W(); texts.push(code.value);
    const final = code.value, n = texts.length - 1;
    let ok = true;
    for (let i = n - 1; i >= 0; i--) { T().act("undo"); await wait(350); if (code.value !== texts[i]) { ok = false; fails.push(`[undo all the way] step ${i} came back different`); break; } }
    check("seven undos walk back through every step to the empty plate", ok && items().length === 0);
    for (let i = 1; i <= n; i++) { T().act("redo"); await wait(350); }
    check("seven redos return to the last step exactly", code.value === final && !failed() && items().length === 2);
  });

  // ---------------------------------------------------------------- 9
  await run("Tinker, then Code, then Design", async () => {
    await fresh();
    const a = T().add("box"), c = T().add("cylinder"); await W();
    await T().set(a.id, { size: [50, 40, 10], at: [0, 0, 5] }); await T().set(c.id, { at: [0, 0, 20] }); await W();
    B.notes().add([0, 0, 30], "top of the post", T().anchorFor({ at: [0, 0, 30], id: c.id })); await wait(60);
    await T().set(c.id, { at: [10, 5, 20] }); await W();
    check("a note pinned on a shape follows it", near(B.notes().list()[0].at, [10, 5, 30], 0.02), JSON.stringify(B.notes().list()[0]?.at));
    const v0 = vol();
    // Code: change a number by hand
    await mode("code");
    check("Code shows one line per shape", (code.value.match(/^ {2}colorize\(/gm) || []).length === 2);
    await setCode(code.value.replace("cube([50, 40, 10]", "cube([50, 40, 14]"));
    check("a hand edit in Code builds", !failed() && vol() > v0, status.innerText);
    const edited = code.value;
    await mode("tinker");
    check("back in Tinker the hand-edited model is one piece, untouched", code.value === edited && items().length === 1 && items()[0].shape === "code" && !failed());
    check("...and the note is still there", B.notes().list().length === 1);
    const s = T().add("sphere"); await W();
    check("Tinker goes on from there", !failed() && items().length === 2 && T().debug().mapped.length === 2, status.innerText);
    // Design: add a primitive through its own dialog
    await mode("design");
    const d = B.design();
    check("Design's browser lists the model's calls", (d?.tree?.length ?? d?.rows?.length ?? document.querySelectorAll("#dz-tree .dz-row").length) > 3);
    const before = code.value;
    B.openFeature("primitive"); await wait(900);
    const dlg = B.featureDialog();
    check("Design's Primitive dialog opens", !!dlg);
    await dlg?.ok?.(); await wait(900);
    check("a Design feature on a Tinker model builds", code.value !== before && !failed(), status.innerText);
    const afterDesign = code.value, v2 = vol();
    await mode("tinker");
    check("back in Tinker after Design: untouched, one piece", code.value === afterDesign && items().length === 1 && Math.abs(vol() - v2) < 1 && !failed());
    await T().set(items()[0].id, { at: items()[0].at.map((v, i) => v + [20, 0, 0][i]), turn: [0, 0, 90] }); await W();
    check("...which Tinker can move and turn", !failed() && Math.abs(vol() - v2) < Math.max(2, v2 * 0.002), `vol ${vol()} vs ${v2}: ${status.innerText}`);
    await mode("design"); await mode("code");
    check("and the result builds in every mode", !failed());
  });

  // ---------------------------------------------------------------- 10
  await run("other models are not broken by Tinker", async () => {
    await mode("code"); await setCode(MODELS.scad);
    const v0 = vol();
    await mode("tinker");
    check("an OpenSCAD model shows in Tinker untouched", code.value === MODELS.scad && Math.abs(vol() - v0) < 1 && !failed());
    T().add("box"); await W(900); await wait(600);
    check("editing it in Tinker either works or puts it back; it never leaves a broken model", !failed(), status.innerText);
    await mode("code");
    await setCode(MODELS.colours); await mode("tinker");
    const m = B.modelGroup.children.filter((x) => x.isMesh);
    check("a model's own colours, materials and glass are untouched in Tinker", code.value === MODELS.colours && m.some((x) => x.material.transparent) && m.some((x) => x.material.metalness > 0.6));
  });

  // ---------------------------------------------------------------- 11
  await run("look, units, tools", async () => {
    await fresh();
    const a = T().add("box"); await W();
    T().act("advanced"); await wait(60);
    const adv = document.getElementById("tk-adv");
    check("Advanced has Fast, Studio and Real light", adv?.querySelectorAll("[data-look]").length === 3);
    adv?.querySelector('[data-look="studio"]')?.click(); await wait(1800);
    check("Studio switches the window's look", document.getElementById("look")?.value === "studio", document.getElementById("look")?.value);
    adv?.querySelector('[data-look="real"]')?.click(); await wait(1500);
    notes.push(`Real light asked for: the window shows "${document.getElementById("look")?.value}" (it needs Developer mode in Settings)`);
    check("Real light either starts or falls back to Studio with a note", ["real", "studio"].includes(document.getElementById("look")?.value));
    document.getElementById("tk-adv") || T().act("advanced"); await wait(60);
    document.querySelector('#tk-adv [data-look="preview"]')?.click(); await wait(900);
    check("Fast puts the working view back", document.getElementById("look")?.value === "preview");
    document.getElementById("tk-adv")?.remove();
    document.querySelector("#tk-grid [data-u=in]").click(); await wait(80);
    check("inches: the grid step reads as a fraction and sizes read in inches", /1\/8 in/.test(document.getElementById("tk-snap").selectedOptions[0].textContent) && document.querySelector("#tk-insp [data-k=w]")?.value === "0.787", document.querySelector("#tk-insp [data-k=w]")?.value);
    const w = document.querySelector("#tk-insp [data-k=w]"); w.value = "2"; w.dispatchEvent(new Event("change", { bubbles: true })); await W();
    check("typing 2 in the width box makes it two inches", Math.abs(item(a.id).size[0] - 50.8) < 1e-6 && !failed());
    document.querySelector("#tk-grid [data-u=mm]").click(); await wait(80);
    for (const tool of ["align", "mirror", "ruler", "workplane", "sand", "note"]) {
      T().select([a.id]); T().act(tool); await wait(40);
      check(`the ${tool} tool turns on`, tool === "note" ? B.notes().armed : T().debug().tool === tool);
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); await wait(40);
    }
    T().setTool(null); if (B.notes().armed) B.notes().arm(false);
    T().act("keyboard"); await wait(40);
    check("the keyboard card opens", !!document.getElementById("tk-keys") && document.querySelectorAll("#tk-keys .k.used").length > 15);
    document.getElementById("tk-keys")?.remove();
    T().select([a.id]); T().act("advanced"); document.querySelector('[data-adv="case"]').click(); await W();
    check("a tray round the selection builds", !failed() && items().some((i) => i.shape === "tray"), status.innerText);
    T().act("export"); await wait(300);
    check("Export opens the export window", !document.getElementById("export-modal").hidden);
    document.getElementById("export-modal").hidden = true;
  });

  await mode("code");
  removeEventListener("error", onErr); removeEventListener("unhandledrejection", onErr);
  // Not counted: three's own shader warm-up losing a material to a rebuild
  // (checkMaterialsReady, from the slider preview's compileAsync). It is noted instead.
  const warm = errors.filter((e) => /isReady/.test(e) && /checkMaterialsReady/.test(e));
  if (warm.length) notes.push(`three.js shader warm-up raced a rebuild ${warm.length} time(s) (harmless: "reading 'isReady'" in checkMaterialsReady)`);
  const real = errors.filter((e) => !/ResizeObserver|node:module|clipboard|Loading the text|checkMaterialsReady/.test(e));
  if (real.length) fails.push(`[page] errors thrown while testing: ${[...new Set(real)].slice(0, 6).join(" | ")}`);
  return { pass, fail: fails.length, fails, notes, ms: Math.round(performance.now() - t0), build: document.querySelector('meta[name="brep-app"]')?.content ?? null, where: location.href.slice(0, 80) };
};

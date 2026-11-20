// The shelves (/models, /access, /lab) on the built site, in a real window:
//
//   the bounce folders   /models/, /access/, /accessibility/, /lab/ land on
//                        ?shelf=<page> with the shelf drawn over the app
//   a bloom              hovering a ball flies its models out, each with its
//                        line drawing (and hidden lines), and no two labels
//                        (or a label and the open ball) overlap
//   a card               hovering a model grows it into its card, the model
//                        is drawn big on the background, balls in the way go
//                        away; heading for another model hands the card over
//   Breppy               changes pose for the area the pointer is in
//   the list             a category click turns the ball into a list; Escape
//                        goes back; Enter in the search lists the matches
//   a pick               a list row flushes the design onto the plate, the
//                        shelf goes and the address loses ?shelf
//   a generator          /lab's tube rack opens the tool's own window
//   a phone              a grid of balls; a tap goes straight to the list
//
//   node build-site.mjs && npx electron scripts/shelf-check.cjs
//   SHOTS=<folder> also saves a screenshot of each state there.
const { app, BrowserWindow } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "dist-site");
const SHOTS = process.env.SHOTS || "";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
  ".json": "application/json", ".css": "text/css", ".woff": "font/woff", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".webm": "video/webm" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let f = path.join(SITE, u === "/" ? "index.html" : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(SITE) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (l, ok, d = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${l}${!ok && d ? "  -- " + String(d).slice(0, 300) : ""}`); };

// in-page helpers: real mouse-type pointer events at a point, element centres, label overlaps
const HELP = `
window.__sh = {
  root: () => document.getElementById("bcshelf"),
  ball: (label) => [...document.querySelectorAll("#bcshelf .ball")].find((b) => b.querySelector(".lbl").firstChild.textContent === label),
  centre: (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; },
  move: (x, y) => document.querySelector("#bcshelf .sh-stage").dispatchEvent(new PointerEvent("pointermove", { pointerType: "mouse", clientX: x, clientY: y, bubbles: true })),
  enter: (el) => { const [x, y] = __sh.centre(el); el.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse", clientX: x, clientY: y })); __sh.move(x, y); },
  overlaps: () => {
    const boxes = [...document.querySelectorAll("#bcshelf .node.on:not(.sel):not(.rest) .nl")].map((e) => [e.textContent, e.getBoundingClientRect()]);
    const ball = document.querySelector("#bcshelf .ball.open")?.getBoundingClientRect();
    const card = document.querySelector("#bcshelf .node.sel .nc")?.getBoundingClientRect();
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const out = [];
    for (let i = 0; i < boxes.length; i++) {
      if (ball && hit(boxes[i][1], ball)) out.push(boxes[i][0] + " / the ball");
      if (card && hit(boxes[i][1], card)) out.push(boxes[i][0] + " / the card");
      for (let j = i + 1; j < boxes.length; j++) if (hit(boxes[i][1], boxes[j][1])) out.push(boxes[i][0] + " / " + boxes[j][0]);
    }
    for (const [name, r] of boxes) if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) out.push(name + " / off screen");
    return out;
  },
  pose: () => (document.querySelector("#bcshelf .hub img")?.src || "").split("/").pop().replace(".webp", ""),
};
true`;

app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.whenReady().then(() => server.listen(0, "127.0.0.1", async () => {
  setTimeout(() => { console.log("  FAIL  timed out"); app.exit(1); }, 300000).unref?.();
  // off-screen rendering: a window parked off the desktop never paints, so its
  // animation frames and transitions (which the shelf runs on) never happen
  const win = new BrowserWindow({ width: 1600, height: 940, show: false, useContentSize: true, webPreferences: { backgroundThrottling: false, offscreen: true } });
  win.webContents.setFrameRate(30);
  const run = (js) => win.webContents.executeJavaScript(js, true);
  const base = `http://127.0.0.1:${server.address().port}`;
  const shot = async (name) => {
    if (!SHOTS) return;
    try { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, `${name}.png`), (await win.webContents.capturePage()).toPNG()); }
    catch (e) { console.log(`  (no screenshot for ${name}: ${e.message})`); }
  };
  const go = async (p) => {
    await win.loadURL(base + p);
    for (let i = 0; i < 120; i++) { if (await run("!!document.getElementById('bcshelf')").catch(() => false)) break; await wait(250); }
    await wait(900);
    await run(HELP);
  };
  try {
    // ------------------------------------------------------------ /models
    await go("/models/");
    let r = await run(`({ q: location.search, balls: document.querySelectorAll("#bcshelf .ball").length,
      parts: getComputedStyle(document.getElementById("shelf") || document.body).position, pose: __sh.pose() })`);
    check("/models/ lands on ?shelf=models", r.q.includes("shelf=models"), r.q);
    check("19 category balls (18 categories + generators)", r.balls === 19, r.balls);
    check("the app's own #shelf card is untouched by the shelf's styles", r.parts !== "fixed", r.parts);
    check("Breppy says hello at rest", r.pose === "hello", r.pose);
    r = await run(`Promise.all(["./breppy.js", "./shelf.js", "./welcome.js"].map((f) => import(f))).then(() => "ok", (e) => String(e))`);
    check("Breppy's and the shelf's modules load", r === "ok", r);
    await shot("01-models-web");

    // Breppy changes for the area the pointer is in, through an in-between move
    await run(`(() => { const b = __sh.ball("Bathroom"); const [x, y] = __sh.centre(b); __sh.move(800, 470); __sh.move((800 + x) / 2, (470 + y) / 2); __sh.move(x - 70, y); return true; })()`);
    await wait(900);
    r = await run("__sh.pose()");
    check("near Bathroom he is a periscope (via the sub dive)", r === "periscope", r);
    await run(`(() => { const b = __sh.ball("Car & bike"); const [x, y] = __sh.centre(b); __sh.move(x + 80, y + 30); __sh.move(x + 70, y + 20); return true; })()`);
    await wait(900);
    r = await run("__sh.pose()");
    check("near Car & bike he is a monster truck", r === "monster-truck", r);

    // a bloom
    await run(`__sh.enter(__sh.ball("Kitchen")); true`);
    await wait(1400);
    r = await run(`(() => { const n = [...document.querySelectorAll("#bcshelf .node.on")];
      return { n: n.length, art: n.filter((e) => e.querySelector(".th .v").getAttribute("d")).length,
        hidden: n.filter((e) => (e.querySelector(".th .h").getAttribute("d") || "").length).length, overlaps: __sh.overlaps() }; })()`);
    check("Kitchen flies out its 13 models", r.n === 13, r.n);
    check("every one has its line drawing", r.art === 13, r.art);
    check("some show hidden lines", r.hidden > 0, r.hidden);
    check("no label overlaps another label or the ball", r.overlaps.length === 0, r.overlaps.join(", "));
    await shot("02-kitchen-bloom");
    for (const cat of ["Garden", "Generators", "Desk", "Accessibility"]) {
      await run(`__sh.move(5, 900); true`); await wait(500);
      await run(`__sh.enter(__sh.ball(${JSON.stringify(cat)})); true`); await wait(1200);
      r = await run("__sh.overlaps()");
      check(`${cat}: no label overlaps`, r.length === 0, r.join(", "));
    }
    // Wall: he wears his shades, and looks over them when a model is picked
    await run(`__sh.move(5, 900); true`); await wait(600);
    await run(`__sh.enter(__sh.ball("Wall")); true`); await wait(1200);
    r = await run("__sh.pose()");
    check("Wall: shades on", r === "shades", r);
    await run(`(() => { const nd = document.querySelector("#bcshelf .node.on .nc"); const [x, y] = __sh.centre(nd); __sh.move(x + 1, y); __sh.move(x, y); return true; })()`);
    await wait(800);
    r = await run("__sh.pose()");
    check("a model picked: the shades slide down", r === "shades-down", r);
    await shot("02c-wall-noticing");
    // the sequence from a review: Kids & toys, away, then Home repair
    await run(`__sh.move(5, 900); true`); await wait(500);
    await run(`__sh.enter(__sh.ball("Kids & toys")); true`); await wait(1200);
    await run(`__sh.move(5, 900); true`); await wait(700);
    await run(`__sh.enter(__sh.ball("Home repair")); true`); await wait(1400);
    r = await run(`[...document.querySelectorAll("#bcshelf .node")].filter((n) => !n.classList.contains("on") && +getComputedStyle(n).opacity > 0.01).length`);
    check("Kids & toys' models are gone once Home repair opens", r === 0, r);
    await shot("02b-home-after-kids");
    await run(`__sh.move(5, 900); true`); await wait(500);
    await run(`__sh.enter(__sh.ball("Kitchen")); true`); await wait(1200);

    // a card
    await run(`(() => { const nd = [...document.querySelectorAll("#bcshelf .node.on")].find((e) => e.querySelector(".nl").textContent === "Citrus juicer");
      const [x, y] = __sh.centre(nd.querySelector(".nc")); __sh.move(x + 1, y); __sh.move(x, y); return true; })()`);
    await wait(900);
    r = await run(`({ sel: document.querySelector("#bcshelf .node.sel .nl")?.textContent, big: document.querySelector("#bcshelf .sh-big").classList.contains("on"),
      away: document.querySelectorAll("#bcshelf .ball.away").length, w: document.querySelector("#bcshelf .node.sel .nc")?.getBoundingClientRect().width })`);
    check("hovering Citrus juicer grows it into its card", r.sel === "Citrus juicer" && r.w > 200, JSON.stringify(r));
    check("the model is drawn big on the background", r.big);
    const ghosts = await run(`[...document.querySelectorAll("#bcshelf .node:not(.on)")].filter((n) => +getComputedStyle(n).opacity > 0.01).length`);
    check("models of balls opened earlier stay hidden", ghosts === 0, ghosts);
    const dim = await run(`getComputedStyle(document.querySelector("#bcshelf .sh-dim")).opacity`);
    check("the background dims behind the card", +dim > 0.3, dim);
    check("balls in the way of the bloom and card step back", r.away > 0, r.away);
    await run(`(() => { const c = document.querySelector("#bcshelf .node.sel .nc"); const [x, y] = __sh.centre(c); __sh.move(x, y); return true; })()`);
    await wait(500);
    r = await run(`document.querySelector("#bcshelf .node.sel .nl")?.textContent`);
    check("the card stays while the pointer is on it", r === "Citrus juicer", r);
    r = await run("__sh.overlaps()");
    check("the card covers no model's name", r.length === 0, r.join(", "));
    r = await run(`(() => { const im = document.querySelector("#bcshelf .hub img").getBoundingClientRect(), hub = document.querySelector("#bcshelf .hub");
      const card = document.querySelector("#bcshelf .node.sel .nc").getBoundingClientRect(), ball = document.querySelector("#bcshelf .ball.open").getBoundingClientRect();
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { shown: +getComputedStyle(hub).opacity > 0.5 && +getComputedStyle(hub.querySelector(".bw")).opacity > 0.5,
        onScreen: im.left >= 0 && im.right <= innerWidth && im.top >= 0 && im.bottom <= innerHeight, clear: !hit(im, card) && !hit(im, ball),
        nodes: [...document.querySelectorAll("#bcshelf .node.on .nc")].filter((n) => hit(im, n.getBoundingClientRect())).length }; })()`);
    check("Breppy stays on screen while a model is picked", r.shown && r.onScreen, JSON.stringify(r));
    check("he stands clear of the card, the ball and the models", r.clear && r.nodes === 0, JSON.stringify(r));
    await shot("03-kitchen-card");
    await run(`(() => { const nd = [...document.querySelectorAll("#bcshelf .node.on:not(.sel)")].find((e) => e.querySelector(".nl").textContent === "Mug tree");
      const [x, y] = __sh.centre(nd.querySelector(".nc")); __sh.move(x + 2, y); __sh.move(x, y); return true; })()`);
    await wait(900);
    r = await run(`document.querySelector("#bcshelf .node.sel .nl")?.textContent`);
    check("heading for Mug tree hands the card over", r === "Mug tree", r);

    // Enter opens the card that is up; Breppy then waits up top with the way back
    await run(`document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); true`);
    await wait(200);
    r = await run(`(() => { const im = document.querySelector("#bcshelf .sh-flush img"); return { on: document.querySelector("#bcshelf .sh-flush")?.classList.contains("on"), src: (im?.src || "").split("/").pop() }; })()`);
    check("Enter on the picked card flushes it", r.on, JSON.stringify(r));
    check("Breppy is caught side-on (no water)", r.src === "side.webp", r.src);
    await shot("14a-flush-side");
    // each stage is waited for (up to 2 s), not timed: a busy machine runs the animation late
    const stage = async (js) => { for (let i = 0; i < 40; i++) { const v = await run(js); if (v.ok) return v; await wait(50); } return await run(js); };
    r = await stage(`(() => { const f = document.querySelector("#bcshelf .sh-flush"); const src = (f?.querySelector("img")?.src || "").split("/").pop(), tip = f?.classList.contains("tip"); return { src, tip, ok: src === "top.webp" && tip }; })()`);
    check("...then tips so we look down on his top", r.src === "top.webp" && r.tip, JSON.stringify(r));
    await shot("14b-flush-top");
    r = await stage(`(() => { const f = document.querySelector("#bcshelf .sh-flush"); const v = f ? { down: f.classList.contains("down"), wp: getComputedStyle(f.querySelector(".wp")).transform } : { gone: true }; v.ok = v.gone || v.down; return v; })()`);
    check("...then spins smaller with the whirlpool shrinking too", r.gone || (r.down && r.wp !== "none"), JSON.stringify(r));
    await shot("14c-flush-down");
    let gone2 = false;
    for (let i = 0; i < 40 && !gone2; i++) { await wait(250); gone2 = await run(`!document.getElementById("bcshelf")`); }
    await wait(600);
    r = await run(`(() => { const c = document.getElementById("bcshelf-back"), ed = document.getElementById("open-btn").getBoundingClientRect(), rc = c?.getBoundingClientRect();
      return { point: c?.classList.contains("point"), text: c?.textContent || "", ring: !!document.getElementById("bcshelf-ring"), nextToEditor: !!rc && Math.abs((rc.top + rc.bottom) / 2 - (ed.top + ed.bottom) / 2) < 30 && rc.right <= ed.left,
        editor: document.getElementById("panel").classList.contains("open"), params: document.getElementById("params").classList.contains("open"),
        head: (document.getElementById("code")?.value || "").split("\\n").find((l) => /catalog:/.test(l)) || "" }; })()`);
    check("Enter opened Mug tree on the plate", gone2 && /catalog: mug-tree/.test(r.head), r.head);
    check("the editor is closed and the Parameters are open", !r.editor && r.params, JSON.stringify(r));
    check("Breppy first points out the Editor button", r.point && r.ring && r.nextToEditor && /The code is in the Editor/.test(r.text), JSON.stringify(r));
    await shot("13a-breppy-points-at-editor");
    await wait(3600);
    r = await run(`(() => { const c = document.getElementById("bcshelf-back"), rc = c?.getBoundingClientRect(), m = window.brepscript.modelScreenBox(), p = document.getElementById("params").getBoundingClientRect();
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { point: c?.classList.contains("point"), text: c?.textContent || "", top: rc?.top, centred: !!rc && Math.abs((rc.left + rc.right) / 2 - innerWidth / 2) < 4,
        clearOfParams: !!m && !hit(m, p), clearOfBreppy: !!m && !!rc && !hit(m, rc), onScreen: !!m && m.left >= 0 && m.right <= innerWidth && m.top >= 0 && m.bottom <= innerHeight }; })()`);
    check("...then waits at the top with the way back", !r.point && r.top <= 12 && r.centred && /Back to all models/.test(r.text), JSON.stringify(r));
    check("the model lands in the free space: clear of the Parameters and of Breppy", r.clearOfParams && r.clearOfBreppy && r.onScreen, JSON.stringify(r));
    await shot("13-back-to-models");
    await run(`document.querySelector("#bcshelf-back .go").click(); true`);
    for (let i = 0; i < 40; i++) { if (await run(`!!document.getElementById("bcshelf")`)) break; await wait(200); }
    await wait(1400);
    await run(HELP);
    r = await run(`({ balls: document.querySelectorAll("#bcshelf .ball:not(.gone)").length, list: document.querySelector("#bcshelf .sh-list")?.classList.contains("on"), q: location.search, chip: !!document.getElementById("bcshelf-back") })`);
    check("the way back opens the whole shelf again", r.balls === 19 && !r.list && r.q.includes("shelf=models") && !r.chip, JSON.stringify(r));

    // the list
    await run(`__sh.ball("Kitchen").click(); true`);
    await wait(1200);
    r = await run(`({ rows: document.querySelectorAll("#bcshelf .row").length, on: document.querySelector("#bcshelf .sh-list").classList.contains("on"),
      listed: !!document.querySelector("#bcshelf .ball.listed"), focus: document.activeElement?.classList.contains("row") })`);
    check("clicking Kitchen turns it into a list of 13", r.rows === 13 && r.on, JSON.stringify(r));
    check("the ball waits at the side", r.listed);
    check("the first row has the keyboard focus", r.focus);
    await run(`(() => { const r = document.querySelectorAll("#bcshelf .row")[2]; r.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" })); return true; })()`);
    await wait(600);
    await shot("04-kitchen-list");
    const backToWeb = async (how, js) => {
      await run(js); await wait(900);
      const s = await run(`({ on: document.querySelector("#bcshelf .sh-list").classList.contains("on"), balls: document.querySelectorAll("#bcshelf .ball:not(.gone)").length,
        arrow: document.querySelector("#bcshelf .sh-back").classList.contains("on") })`);
      check(`${how} goes back to the web`, !s.on && s.balls === 19 && !s.arrow, JSON.stringify(s));
    };
    r = await run(`(() => { const b = document.querySelector("#bcshelf .sh-back"); const r = b.getBoundingClientRect(); return { on: b.classList.contains("on"), x: r.left, y: r.top }; })()`);
    check("a back arrow shows at the top left", r.on && r.x < 40 && r.y < 90, JSON.stringify(r));
    await backToWeb("Escape", `dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); true`);
    await run(`__sh.ball("Kitchen").click(); true`); await wait(1000);
    await backToWeb("the back arrow", `(() => { const b = document.querySelector("#bcshelf .sh-back"); const [x, y] = __sh.centre(b);
      document.elementFromPoint(x, y).click(); return true; })()`);
    await run(`__sh.ball("Kitchen").click(); true`); await wait(1000);
    await backToWeb('"back to all" under the ball', `(() => { const b = document.querySelector("#bcshelf .ball.listed .back"); const [x, y] = __sh.centre(b);
      document.elementFromPoint(x, y).click(); return true; })()`);
    await run(`(() => { const q = document.querySelector("#bcshelf .sh-search input"); q.value = "hook"; q.dispatchEvent(new Event("input"));
      q.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })); return true; })()`);
    await wait(1200);
    r = await run(`({ rows: document.querySelectorAll("#bcshelf .row").length, h: document.querySelector("#bcshelf .sh-list h2")?.textContent })`);
    check("Enter in the search lists the matches", r.rows >= 4 && r.h === '"hook"', JSON.stringify(r));
    await shot("05-search-hook");

    // a pick: a row flushes the design onto the plate
    await run(`(() => { const r = [...document.querySelectorAll("#bcshelf .row")].find((e) => /Coat hook/.test(e.textContent)) || document.querySelector("#bcshelf .row"); r.click(); return r.dataset.id; })()`);
    await wait(500);
    await shot("06-flush");
    let gone = false;
    for (let i = 0; i < 40 && !gone; i++) { await wait(250); gone = await run(`!document.getElementById("bcshelf")`); }
    await wait(2500);
    r = await run(`({ q: location.search, head: (document.getElementById("code")?.value || "").split("\\n").find((l) => /catalog:/.test(l)) || "" })`);
    check("the shelf goes once the pick is made", gone);
    check("the design is on the plate", /From the BREPcode catalog: [a-z-]*hook/.test(r.head), r.head);
    check("the address loses ?shelf", !r.q.includes("shelf"), r.q);
    r = await run(`({ editor: document.getElementById("panel").classList.contains("open"), params: document.getElementById("params").classList.contains("open") })`);
    check("its sliders come forward, not the code", !r.editor && r.params, JSON.stringify(r));
    await shot("07-picked-on-plate");

    // ------------------------------------------------------------ from inside the app: the Toolbox rows
    for (const [row, page, label] of [["models-shelf-row", "models", "Browse all models"], ["lab-shelf-row", "lab", "The whole Lab shelf"], ["access-shelf-row", "access", "The whole Access shelf"]]) {
      r = await run(`(async () => {
        // the Toolbox button is in the editor's bar: open the editor first, as a person would
        const tb = document.getElementById("tools-btn");
        if (!tb.getBoundingClientRect().width) { document.getElementById("open-btn").click(); await new Promise((res) => setTimeout(res, 500)); }
        document.getElementById("tools-btn").click();
        await new Promise((res) => setTimeout(res, 300));
        const sub = document.getElementById(${JSON.stringify(row)}).closest("#lab-sub-rows, #access-sub-rows");
        if (sub && !sub.classList.contains("open")) document.getElementById(sub.id === "lab-sub-rows" ? "lab-row" : "access-row").click();
        await new Promise((res) => setTimeout(res, 300));
        const b = document.getElementById(${JSON.stringify(row)}), rect = b.getBoundingClientRect();
        const shown = rect.width > 0 && rect.height > 0 && b.textContent.includes(${JSON.stringify(label)});
        b.click();
        for (let i = 0; i < 40 && !document.getElementById("bcshelf"); i++) await new Promise((res) => setTimeout(res, 150));
        await new Promise((res) => setTimeout(res, 400));
        const tab = document.querySelector('#bcshelf .sh-tabs [aria-current="page"]')?.dataset.p;
        const q = location.search;
        document.querySelector("#bcshelf .sh-x")?.click();
        await new Promise((res) => setTimeout(res, 500));
        return { shown, tab, q };
      })()`);
      check(`Toolbox > ${label} opens the ${page} shelf`, r.shown && r.tab === page && r.q.includes(`shelf=${page}`), JSON.stringify(r));
      if (page === "models") { await run(`document.getElementById("tools-btn").click(); true`); await wait(500); await shot("12-toolbox-browse-all"); await run(`document.getElementById("tools-btn").click(); true`); await wait(300); }
    }

    // ------------------------------------------------------------ /access, /accessibility
    await go("/accessibility/");
    r = await run(`({ q: location.search, balls: [...document.querySelectorAll("#bcshelf .ball .lbl")].map((l) => l.firstChild.textContent),
      tab: document.querySelector('#bcshelf .sh-tabs [aria-current="page"]')?.dataset.p })`);
    check("/accessibility/ opens the Access shelf", r.q.includes("shelf=access") && r.tab === "access", JSON.stringify(r));
    check("Access has its four groups", r.balls.join() === "Grip & hold,Open & turn,Dress & get around,Meals, meds & bottles", r.balls.join());
    await run(`(() => { const q = document.querySelector("#bcshelf .sh-search input"); q.focus(); q.value = "hook"; q.dispatchEvent(new Event("input")); return true; })()`);
    await wait(80);
    r = await run(`document.querySelector("#bcshelf .hub .bub").textContent`);
    check("the search on /access looks through every model", /^\d+ models match "hook"/.test(r) && parseInt(r, 10) >= 4, r);
    await wait(900);
    r = await run(`({ rows: document.querySelectorAll("#bcshelf .sh-list.on .row").length, h: document.querySelector("#bcshelf .sh-list h2")?.textContent, focus: document.activeElement === document.querySelector("#bcshelf .sh-search input") })`);
    check("...and lists every match as you type, without Enter, the caret still in the box", r.rows >= 4 && r.h === '"hook"' && r.focus, JSON.stringify(r));
    await run(`(() => { const q = document.querySelector("#bcshelf .sh-search input"); q.value = "wall hook"; q.dispatchEvent(new Event("input")); return true; })()`);
    await wait(500);
    r = await run(`({ rows: document.querySelectorAll("#bcshelf .sh-list.on .row").length, h: document.querySelector("#bcshelf .sh-list h2")?.textContent })`);
    check("...two words narrow it: each has to be found in the model", r.rows >= 1 && r.h === '"wall hook"', JSON.stringify(r));
    await run(`document.querySelector("#bcshelf .sh-search input").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); true`);
    await wait(300);
    r = await run(`({ shelf: !!document.getElementById("bcshelf"), q: document.querySelector("#bcshelf .sh-search input")?.value })`);
    check("Escape in the search clears it and keeps the shelf", r.shelf && r.q === "", JSON.stringify(r));
    await run(`__sh.enter(__sh.ball("Meals, meds & bottles")); true`); await wait(1200);
    r = await run("__sh.overlaps()");
    check("Access bloom: no label overlaps", r.length === 0, r.join(", "));
    await run(`__sh.move(5, 900); true`); await wait(600);
    await run(`__sh.enter(__sh.ball("Open & turn")); true`); await wait(1200);
    await run(`(() => { const nd = [...document.querySelectorAll("#bcshelf .node.on")].find((e) => e.querySelector(".nl").textContent === "Easy cap");
      nd.querySelector(".nc").click(); return true; })()`);
    gone = false;
    for (let i = 0; i < 40 && !gone; i++) { await wait(250); gone = await run(`!document.getElementById("bcshelf")`); }
    await wait(1500);
    r = await run(`({ open: document.getElementById("toolapp")?.classList.contains("open"), tool: document.getElementById("toolapp-frame")?.dataset.tool,
      row: !!document.querySelector('#access-sub-rows [data-toolapp="cap"]') })`);
    check("Easy cap opens its own window from /access", gone && r.open && r.tool === "cap", JSON.stringify(r));
    check("Easy cap has a Toolbox row under Accessible models", r.row);
    // with the Easy cap app installed beside the site (dist-site/cap, as on the host): its model lands on the plate
    if (fs.existsSync(path.join(SITE, "cap", "index.html"))) {
      await run(`document.getElementById("toolapp").querySelector(".close-btn")?.click(); document.querySelector('#access-sub-rows [data-toolapp="cap"]').click(); true`);
      let head = "";
      for (let i = 0; i < 60 && !/Easy cap/.test(head); i++) { await wait(500); head = await run(`(document.getElementById("code")?.value || "").slice(0, 400)`); }
      check("from the Toolbox, the cap is built on the plate", /Accessible models › Easy cap/.test(head) && /importedMesh\("cap-1\.stl"\)/.test(head), head.slice(0, 200));
      await wait(3000);
      r = await run(`(document.getElementById("status-text")?.textContent || "")`);
      check("the cap on the plate is its real size", /3[45](\.\d)? . 3[45](\.\d)? . 7\d/.test(r), r);
      await shot("08b-easy-cap-on-plate");
    }
    await shot("08-access");

    // ------------------------------------------------------------ /lab
    await go("/lab/");
    r = await run("__sh.pose()");
    check("on /lab Breppy wears his safety goggles", r === "goggles", r);
    await shot("09-lab");
    await run(`__sh.enter(__sh.ball("Racks")); true`); await wait(1200);
    await run(`(() => { const nd = [...document.querySelectorAll("#bcshelf .node.on")].find((e) => e.querySelector(".nl").textContent === "Tube rack");
      nd.querySelector(".nc").click(); return true; })()`);
    gone = false;
    for (let i = 0; i < 40 && !gone; i++) { await wait(250); gone = await run(`!document.getElementById("bcshelf")`); }
    await wait(1500);
    r = await run(`({ open: document.getElementById("toolapp")?.classList.contains("open"), tool: document.getElementById("toolapp-frame")?.dataset.tool })`);
    check("the tube rack opens its own window", gone && r.open && r.tool === "tuberack", JSON.stringify(r));

    // ------------------------------------------------------------ a small laptop
    win.setContentSize(1280, 720);
    await go("/models/");
    for (const cat of ["Kitchen", "Home repair", "Garden", "Desk"]) {
      await run(`__sh.move(5, 700); true`); await wait(600);
      await run(`__sh.enter(__sh.ball(${JSON.stringify(cat)})); true`); await wait(2200);
      r = await run(`({ open: !!document.querySelector("#bcshelf .ball.open"), overlaps: __sh.overlaps(), bub: document.querySelector("#bcshelf .hub .bub").textContent })`);
      // a bloom that would not fit is not opened: the bubble says to click instead
      check(`1280x720 ${cat}: fits with nothing overlapping, or asks for a click`, r.open ? r.overlaps.length === 0 : /click for all/.test(r.bub), JSON.stringify(r).slice(0, 200));
      if (r.open) {
        await run(`(() => { const nd = document.querySelector("#bcshelf .node.on .nc"); const [x, y] = __sh.centre(nd); __sh.move(x + 1, y); __sh.move(x, y); return true; })()`);
        await wait(900);
        r = await run(`(() => { const c = document.querySelector("#bcshelf .node.sel .nc")?.getBoundingClientRect(); return c ? { l: c.left, r: c.right, t: c.top, b: c.bottom, w: innerWidth, h: innerHeight } : null; })()`);
        check(`1280x720 ${cat}: the card is all on screen`, !!r && r.l >= 0 && r.t >= 0 && r.r <= r.w && r.b <= r.h, JSON.stringify(r));
        if (cat === "Kitchen") await shot("09b-laptop-card");
      }
    }

    // a click on the spot where a model ball was (it grew into its card beside the bloom) opens it
    await go("/models/");
    await run(`__sh.enter(__sh.ball("Desk")); true`); await wait(1400);
    r = await run(`(async () => {
      const nd = [...document.querySelectorAll("#bcshelf .node.on")].find((e) => e.querySelector(".nl").textContent === "Pen holder");
      const rc = nd.querySelector(".nc").getBoundingClientRect(), x = rc.x + rc.width / 2, y = rc.y + rc.height / 2;
      __sh.move(x + 1, y); __sh.move(x, y);
      await new Promise((res) => setTimeout(res, 900));
      const moved = !!document.querySelector("#bcshelf .node.sel") && document.querySelector("#bcshelf .node.sel .nl").textContent === "Pen holder";
      const el = document.elementFromPoint(x, y);
      el.dispatchEvent(new MouseEvent("click", { clientX: x, clientY: y, bubbles: true }));
      el.dispatchEvent(new MouseEvent("dblclick", { clientX: x, clientY: y, bubbles: true }));
      return { moved, under: el.className?.baseVal ?? el.className };
    })()`);
    let gone3 = false;
    for (let i = 0; i < 40 && !gone3; i++) { await wait(250); gone3 = await run(`!document.getElementById("bcshelf")`); }
    await wait(1500);
    const head3 = await run(`(document.getElementById("code")?.value || "").split("\\n").find((l) => /catalog:/.test(l)) || ""`);
    check("a click where the model ball was opens it", r.moved && gone3 && /catalog: pen-cup/.test(head3), JSON.stringify(r) + " " + head3);

    // ------------------------------------------------------------ a phone
    win.setContentSize(390, 844);
    await go("/models/");
    r = await run(`({ narrow: document.getElementById("bcshelf").classList.contains("narrow"),
      inView: [...document.querySelectorAll("#bcshelf .ball")].every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) })`);
    check("a phone gets the grid", r.narrow && r.inView, JSON.stringify(r));
    await wait(900);
    // the web drawn to fit: Breppy small in the middle, every ball and its name on the one screen
    r = await run(`(() => {
      const root = document.getElementById("bcshelf"), st = root.querySelector(".sh-stage"), top = st.getBoundingClientRect().top;
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      const boxes = [...root.querySelectorAll(".ball")].map((b) => [b.getBoundingClientRect(), b.querySelector(".lbl").getBoundingClientRect()]);
      const all = boxes.flat(), hub = root.querySelector(".hub"), him = hub.querySelector("img").getBoundingClientRect();
      const words = [...hub.querySelectorAll(".t, .s, .bub")].filter((e) => e.offsetHeight).map((e) => e.getBoundingClientRect());
      let over = 0;
      boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j && a.some((x) => b.some((y) => hit(x, y)))) over++; }));
      return { balls: boxes.length, scrolls: st.scrollHeight > st.clientHeight + 1,
        onScreen: all.every((q) => q.left >= 0 && q.right <= innerWidth && q.top >= top && q.bottom <= innerHeight), over,
        himH: Math.round(him.height), himMid: Math.abs(him.left + him.width / 2 - innerWidth / 2) < 6 && Math.abs(him.top + him.height / 2 - (top + innerHeight) / 2) < 110,
        himClear: all.every((q) => !hit(q, him) && !words.some((t) => hit(q, t))), bar: root.querySelector(".sh-top").offsetHeight };
    })()`);
    check("a phone: every ball on the one screen, none overlapping, no scrolling", r.balls === 19 && r.onScreen && !r.over && !r.scrolls, JSON.stringify(r));
    check("a phone: Breppy is small, in the middle, clear of the balls", r.himH <= 60 && r.himMid && r.himClear, JSON.stringify(r));
    check("a phone: the name, the shelves and the close button share a line", r.bar <= 104, JSON.stringify(r));
    await shot("10-phone-grid");
    await go("/access/"); await wait(900);
    r = await run(`(() => { const root = document.getElementById("bcshelf"), top = root.querySelector(".sh-stage").getBoundingClientRect().top;
      const all = [...root.querySelectorAll(".ball")].flatMap((b) => [b.getBoundingClientRect(), b.querySelector(".lbl").getBoundingClientRect()]);
      return { balls: all.length / 2, onScreen: all.every((q) => q.left >= 0 && q.right <= innerWidth && q.top >= top && q.bottom <= innerHeight), rows: root.classList.contains("rows") }; })()`);
    check("a phone: a small shelf is a ring round him", r.balls === 4 && r.onScreen && !r.rows, JSON.stringify(r));
    await shot("10b-phone-ring");
    await go("/models/");
    await run(`__sh.ball("Accessibility").click(); true`); await wait(1200);
    r = await run(`(() => { const root = document.getElementById("bcshelf"), l = root.querySelector(".sh-list"), row = l.querySelector(".row"), st = root.querySelector(".sh-stage");
      const rr = row.getBoundingClientRect(), ball = root.querySelector(".ball.listed").getBoundingClientRect(), back = root.querySelector(".sh-back").getBoundingClientRect(), lr = l.getBoundingClientRect();
      return { rows: l.querySelectorAll(".row").length, w: lr.width, rowH: rr.height, thumb: row.querySelector(".rt").offsetWidth, arrow: getComputedStyle(row.querySelector(".op")).opacity,
        stripClear: ball.bottom <= lr.top + 1 && back.bottom <= lr.top + 1 && ball.right <= innerWidth, oneScroller: st.scrollHeight <= st.clientHeight + 1 && l.scrollHeight > l.clientHeight }; })()`);
    check("a tap goes straight to the list, full width", r.rows === 14 && r.w > 340, JSON.stringify(r));
    check("a phone list: thumb-sized rows, the arrow showing, one thing that scrolls, the ball and the way back above it", r.rowH >= 68 && r.thumb >= 56 && r.arrow === "1" && r.stripClear && r.oneScroller, JSON.stringify(r));
    await shot("11-phone-list");
    win.setContentSize(360, 640);
    await go("/models/"); await wait(900);
    r = await run(`(() => { const root = document.getElementById("bcshelf"), st = root.querySelector(".sh-stage"), top = st.getBoundingClientRect().top;
      const all = [...root.querySelectorAll(".ball")].flatMap((b) => [b.getBoundingClientRect(), b.querySelector(".lbl").getBoundingClientRect()]);
      return { onScreen: all.every((q) => q.left >= 0 && q.right <= innerWidth && q.top >= top && q.bottom <= innerHeight), scrolls: st.scrollHeight > st.clientHeight + 1 }; })()`);
    check("a small phone still fits every ball", r.onScreen && !r.scrolls, JSON.stringify(r));
    await shot("12-small-phone");
  } catch (e) {
    check("no exceptions", false, e.stack || e);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); app.exit(fail ? 1 : 0);
}));

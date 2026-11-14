// The shelves' social preview cards (1200x630), from the real built site:
// each shelf's web of category balls is rendered on its own (no top bar, no
// title) and set beside a big title, the address and Breppy, so the card
// reads at the size a feed shows it.
//
//   node build-site.mjs && npx electron scripts/shelf-cards.cjs <out folder>
//   writes shelf-models-card.jpg, shelf-access-card.jpg, shelf-lab-card.jpg
const { app, BrowserWindow } = require("electron");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "dist-site");
const last = process.argv[process.argv.length - 1];
const OUT = path.resolve(last.endsWith(".cjs") ? "." : last);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
  ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml", ".webp": "image/webp" };
let shots = {};                                 // the web renders, served to the card page
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (u.startsWith("/__shot/")) { res.writeHead(200, { "content-type": "image/png" }); res.end(shots[u.slice(8)]); return; }
  let f = path.join(SITE, u === "/" ? "index.html" : u);
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  if (!f.startsWith(SITE) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const CARDS = [
  { page: "models", title: "Every printable model", sub: "Phone stands, hooks, boxes, planters, cookie cutters and 200 more. Every size a slider.", url: "brepcode.com/models", pose: "breppy/hello.webp" },
  { page: "access", title: "Tools for easier daily living", sub: "Grips, jar openers, key turners, sock aids and a squeezer for any bottle, sized to a person.", url: "brepcode.com/access", pose: "breppy/poses/starry.webp" },
  { page: "lab", title: "Lab helpers, sized to your kit", sub: "Tube racks for any tube, a trash can funnel holder, caps, bottle racks and bench bins.", url: "brepcode.com/lab", pose: "breppy/poses/goggles.webp" },
];
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

app.on("window-all-closed", () => {});           // closing the web window must not quit before the cards are made
app.whenReady().then(() => server.listen(0, "127.0.0.1", async () => {
  setTimeout(() => { console.log("timed out"); app.exit(1); }, 240000).unref?.();
  fs.mkdirSync(OUT, { recursive: true });
  const base = `http://127.0.0.1:${server.address().port}`;
  const make = (w, h) => { const b = new BrowserWindow({ width: w, height: h, show: false, useContentSize: true, webPreferences: { backgroundThrottling: false, offscreen: true } }); b.webContents.setFrameRate(30); return b; };
  // 1. the web alone, in the shape of the card's right-hand panel (680x630, rendered at 1.6x)
  const webWin = make(1088, 1008);
  webWin.webContents.on("console-message", (e, level, msg) => { if (level >= 3) console.log("page error:", msg); });
  for (const c of CARDS) {
    await webWin.loadURL(`${base}/${c.page}/`);
    for (let i = 0; i < 120; i++) { if (await webWin.webContents.executeJavaScript("!!document.getElementById('bcshelf')").catch(() => false)) break; await wait(250); }
    await webWin.webContents.executeJavaScript(`(() => {
      // Breppy stays where the threads meet; his title and bubble go (the card has its own words)
      for (const s of ["#bcshelf .sh-top", "#bcshelf .sh-count", "#bcshelf .hub .t", "#bcshelf .hub .s", "#bcshelf .hub .bub"]) document.querySelector(s).style.visibility = "hidden";
      const st = document.querySelector("#bcshelf .sh-stage"); st.style.top = "34px"; st.style.bottom = "44px";
      const bw = document.querySelector("#bcshelf .hub .bw"); bw.style.transition = "none";
      const big = () => { bw.style.transform = "scale(1.7)"; bw.style.opacity = "1"; };
      big(); setInterval(big, 100);              // over the shelf's own lean and scale
      dispatchEvent(new Event("resize"));
      return true; })()`).catch((e) => console.log("web step failed:", c.page, e.message));
    await wait(2600);                           // the layout settles and the orbiting thumbnails get their drawings
    shots[c.page] = (await webWin.webContents.capturePage()).toPNG();
  }
  webWin.destroy();
  // 2. the card: title, line, address and Breppy on the left, the web on the right
  const card = make(1200, 630);
  for (const c of CARDS) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0; }
      body { width: 1200px; height: 630px; overflow: hidden; font-family: "Segoe UI", system-ui, sans-serif; color: #e9eefb;
        background: radial-gradient(700px 520px at 12% 18%, rgba(60,200,189,.22), transparent 62%), radial-gradient(640px 520px at 92% 88%, rgba(155,123,255,.24), transparent 62%), linear-gradient(180deg, #101a2e, #070b16); }
      .web { position: absolute; right: 0; top: 0; width: 680px; height: 630px; background: url(${base}/__shot/${c.page}) center / cover no-repeat;
        -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 90px); }
      .left { position: absolute; left: 64px; top: 0; bottom: 0; width: 520px; display: flex; flex-direction: column; justify-content: center; }
      .logo { font-weight: 800; font-size: 30px; letter-spacing: .2px; margin-bottom: 26px; }
      .logo b { background: linear-gradient(90deg, #3cc8bd, #9b7bff); -webkit-background-clip: text; background-clip: text; color: transparent; }
      h1 { font-size: 60px; line-height: 1.04; font-weight: 800; letter-spacing: -.5px; margin-bottom: 20px; }
      p { font-size: 25px; line-height: 1.3; color: #b8c4dc; margin-bottom: 30px; max-width: 470px; }
      .url { align-self: flex-start; padding: 12px 24px; border-radius: 999px; font-weight: 700; font-size: 25px; color: #0b1220; background: linear-gradient(90deg, #3cc8bd, #8fe9df); }
      .free { margin-left: 14px; font-size: 19px; color: #8ea0c0; align-self: center; }
      .row { display: flex; align-items: center; }
      .breppy { position: absolute; left: 470px; bottom: 22px; height: 170px; filter: drop-shadow(0 10px 18px rgba(0,0,0,.55)); }
    </style></head><body>
      <div class="web"></div>
      <div class="left"><div class="logo">BREP<b>code</b></div><h1>${esc(c.title)}</h1><p>${esc(c.sub)}</p>
        <div class="row"><span class="url">${esc(c.url)}</span><span class="free">free, no account</span></div></div>
    </body></html>`;
    // a page from disk, out of reach of the site's service worker
    const tmp = path.join(require("node:os").tmpdir(), `shelf-card-${c.page}.html`);
    fs.writeFileSync(tmp, html);
    await card.loadFile(tmp);
    await wait(1200);
    // text must fit: nothing in the left column may run past its box
    const fit = await card.webContents.executeJavaScript(`(() => { const L = document.querySelector(".left").getBoundingClientRect();
      return [...document.querySelectorAll(".left *")].every((e) => { const r = e.getBoundingClientRect(); return r.right <= 1200 - 0 && r.bottom <= 630 && r.top >= 0 && e.scrollWidth <= e.clientWidth + 1; }); })()`);
    const file = path.join(OUT, `shelf-${c.page}-card.jpg`);
    fs.writeFileSync(file, (await card.webContents.capturePage()).resize({ width: 1200, height: 630, quality: "best" }).toJPEG(90));
    console.log(`wrote ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)${fit ? "" : "  TEXT DOES NOT FIT"}`);
  }
  server.close(); app.exit(0);
}));

// Picture QR: the vendored pictoqr solver, the grid that rides in the code, and the lazy load.
import { readFileSync } from "node:fs";
import { packGrid, unpackGrid, makePictureQrOp } from "../viewer/codes.js";
import { createArtQR } from "../viewer/vendor/pictoqr/art/create.js";
let pass = 0, fail = 0;
const check = (name, ok) => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };

// a ring, as RGBA
const W = 128, data = new Uint8ClampedArray(W * W * 4);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  const r = Math.hypot(x - 64, y - 64), dark = r < 40 && r > 20, i = (y * W + x) * 4;
  data[i] = data[i + 1] = data[i + 2] = dark ? 0 : 255; data[i + 3] = 255;
}
const t0 = Date.now();
const r = createArtQR({ text: "https://brepcode.com", image: { width: W, height: W, data } });
check(`the solver makes a code from a picture (${Date.now() - t0} ms, ${r.size}×${r.size})`, r.size === 49 && r.modules.length === 49 * 49);
check(`the picture shows (${(r.stats.fidelity * 100).toFixed(0)}% of its squares match)`, r.stats.fidelity > 0.8);
const b64 = packGrid(r.modules, r.size);
const g = unpackGrid(b64, r.size);
let same = true;
for (let y = 0; y < r.size; y++) for (let x = 0; x < r.size; x++) if (g.grid[y][x] !== r.modules[y * r.size + x]) same = false;
check(`the grid survives the trip through the code (${b64.length} characters)`, same);
let msg = "";
try { makePictureQrOp()({ text: "x" }); } catch (e) { msg = e.message; }
check("pictureqr() without a grid says where to make one", /Picture QR/.test(msg));
const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
check("the maker loads on the click, never at startup", /import\("\.\/pictureqr\.js"\)/.test(HTML) && !/^\s*import .*pictureqr/m.test(HTML));
const B = readFileSync(new URL("../build-site.mjs", import.meta.url), "utf8");
check("the site build ships the maker and its solver", /"pictureqr\.js"/.test(B) && /viewer\/vendor\/pictoqr/.test(B));
check("stamping places, then moves on another click, with a width slider", HTML.includes("function movePlacedCode(hit)") && HTML.includes("insertStampDial(widthName") && HTML.includes("stamp-done"));
check("the MIT licence travels with the solver", /MIT License/.test(readFileSync(new URL("../viewer/vendor/pictoqr/LICENSE", import.meta.url), "utf8")));
check("a Picture QR stamped (or wrapped) on a face carries the picto-qr credit in its code", HTML.includes("PICTO_CREDIT_LINE = `") && /PICTO_CREDIT_LINE = `[^`]*picto-qr by @nejcar20[^`]*MIT License/.test(HTML) && HTML.includes('${header}${o.plain ? "" : PICTO_CREDIT_LINE}'));
// colours: picture colours come out as a few dark filaments, survive the trip
// through the code, and become one colour per filament in the model
{
  const { printColours } = await import("../viewer/pictureqr.js");
  const { packTones, unpackTones } = await import("../viewer/codes.js");
  const { rgbToOklab } = await import("../viewer/vendor/pictoqr/art/color.js");
  // a two-colour picture: a red ring and a blue dot on white
  const P = new Uint8ClampedArray(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - 64, y - 64), i = (y * W + x) * 4;
    const [cr, cg, cb] = d < 12 ? [30, 60, 220] : d > 22 && d < 42 ? [220, 40, 40] : [255, 255, 255];
    P[i] = cr; P[i + 1] = cg; P[i + 2] = cb; P[i + 3] = 255;
  }
  const rc = createArtQR({ text: "https://brepcode.com", image: { width: W, height: W, data: P } });
  const col = printColours(rc, { mode: "picture", filaments: 4 });
  check(`picture colours give the main dark plus picture filaments (${col.palette.join(" ")})`, col.palette.length >= 2 && col.palette.length <= 4);
  const darkEnough = col.palette.every((h) => rgbToOklab([1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)))[0] <= 0.351);
  check("every square colour stays dark enough to scan", darkEnough);
  const mono = printColours(rc, { mode: "mono", dark: "#202020" });
  check("two-colour mode is one square colour", mono.palette.length === 1 && mono.palette[0] === "#202020");
  const t = unpackTones(packTones(col.tones, rc.size), rc.size);
  let same = true;
  for (let y = 0; y < rc.size; y++) for (let x = 0; x < rc.size; x++) if (t[y][x] !== col.tones[y * rc.size + x]) same = false;
  check("the colour per square survives the trip through the code", same);
  const shape = makePictureQrOp()({ size: rc.size, grid: packGrid(rc.modules, rc.size), palette: col.palette, tones: packTones(col.tones, rc.size), baseColor: "#f2f2f2" });
  const seen = new Set();
  const walk = (n) => { if (!n || typeof n !== "object" || seen.has(n)) return; seen.add(n); for (const v of Object.values(n)) if (v && typeof v === "object") walk(v); };
  walk(shape);
  const colours = new Set([...seen].map((n) => n.color).filter((c) => typeof c === "string"));
  check(`the model has one colour per filament plus the plate (${colours.size})`, colours.size === col.palette.length + 1);
}

// credit: the licence notice travels with the code, and the creator is named where it is used
{
  const M = readFileSync(new URL("../viewer/pictureqr.js", import.meta.url), "utf8");
  check("the maker window credits picto-qr, its creator and the MIT License",
    M.includes("github.com/nejcar20/picto-qr") && M.includes("@nejcar20") && /MIT License/.test(M));
  check("the (i) Credits & licences section credits it too",
    /Picture QR codes<\/b> are made with[\s\S]{0,200}github\.com\/nejcar20\/picto-qr[\s\S]{0,400}MIT License/.test(HTML));
  check("a plaque's code names it", HTML.includes("picto-qr by @nejcar20 (github.com/nejcar20/picto-qr), MIT License"));
}

// Wi-Fi join codes: the WIFI: format phone cameras read, special characters escaped
const { wifiText } = await import("../viewer/pictureqr.js");
check("a WPA network", wifiText({ ssid: "Home", password: "pa55" }) === "WIFI:T:WPA;S:Home;P:pa55;;");
check("special characters are escaped", wifiText({ ssid: "My;Net", password: 'a:b,c"d\\e' }) === 'WIFI:T:WPA;S:My\\;Net;P:a\\:b\\,c\\"d\\\\e;;');
check("an open, hidden network", wifiText({ ssid: "Cafe", security: "nopass", hidden: true }) === "WIFI:T:nopass;S:Cafe;H:true;;");
check("no name, no code", wifiText({ ssid: "" }) === "");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

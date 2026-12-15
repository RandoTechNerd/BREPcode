#!/usr/bin/env node
// The last step before a site zip goes to Lovable: point the page at the Rust
// kernel's wasm in the asset store, PROVE the file there is the one this build
// was made with, and only then write BREPcode-site.zip.
//
// Why it exists. The Rust kernel's wasm is too big for /brep/, so it is
// uploaded to the site's asset store by hand and viewer/index.html carries its
// address (RUST_0132_ASSET). Every kernel update needs a new upload and a new
// address. A zip that still names the OLD address loads an old wasm under new
// glue: nothing errors on screen, the worker fails once and every model builds
// on the slow JS kernel. This script makes that mistake impossible to ship.
//
//   node tools/release-site.mjs --prepare
//       copies the wasm to release/brep_kernel_bg-<version>.wasm, the file to
//       upload to the asset store, and prints its size and sha256
//
//   node tools/release-site.mjs /__l5e/assets-v1/<id>/brep_kernel_bg-<version>.wasm
//       1. downloads that address from the live site and compares it byte for
//          byte (sha256) with vendor/brep-kernel-rust/brep_kernel_bg.wasm
//       2. writes the address into viewer/index.html and docs/deploy-lovable.md
//       3. runs build-site.mjs
//       4. opens the zip it wrote and checks it again: the page in it names the
//          address, the kernel glue in it is this build's, nothing is missing
//       Anything that does not match stops it with the reason, the zip unwritten
//       or removed.
//
//   --verify-only <address>     step 1 alone; changes nothing
//   --site https://example.com  another host than brepcode.com
//   --wasm <file>               compare against another file (for testing this script)

import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import JSZip from "jszip";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const SITE = (opt("--site") || "https://brepcode.com").replace(/\/+$/, "");
const WASM = opt("--wasm") || "vendor/brep-kernel-rust/brep_kernel_bg.wasm";
const PAGE = "viewer/index.html", DOC = "docs/deploy-lovable.md", ZIP = "BREPcode-site.zip";
const sha = (b) => createHash("sha256").update(b).digest("hex");
const stop = (msg) => { console.error(`\nSTOPPED: ${msg}\n`); process.exit(1); };

if (!existsSync(PAGE) || !existsSync(WASM)) stop(`run this from the BREPcode folder (no ${existsSync(PAGE) ? WASM : PAGE} here)`);
const version = JSON.parse(readFileSync("vendor/brep-kernel-rust/package.json", "utf8")).version;
const wasm = readFileSync(WASM);
const want = { bytes: wasm.length, sha: sha(wasm) };
const uploadName = `brep_kernel_bg-${version}.wasm`;

if (flag("--prepare")) {
  mkdirSync("release", { recursive: true });
  copyFileSync(WASM, `release/${uploadName}`);
  console.log(`Upload this file to the site's asset store:\n  release/${uploadName}\n  ${want.bytes.toLocaleString("en-US")} bytes, sha256 ${want.sha}`);
  console.log(`\nThen run:\n  node tools/release-site.mjs <the address it was given, starting /__l5e/assets-v1/>`);
  process.exit(0);
}

const address = args.find((a, i) => !a.startsWith("--") && !["--site", "--wasm"].includes(args[i - 1]));
if (!address) stop("give the wasm's address in the asset store, e.g. /__l5e/assets-v1/<id>/" + uploadName + "  (or --prepare first)");
// the address as the asset store shows it, or the whole link; a shell that rewrote
// the leading slash into a folder path (Git Bash does) is seen through
const path = /\/__l5e\/assets-v1\/[0-9a-f-]{36}\/[^/?#\s]+\.wasm/.exec(address)?.[0];
if (!path) stop(`"${address}" does not look like an asset store address (/__l5e/assets-v1/<id>/<name>.wasm)`);

// ---- 1. the file at that address is this build's wasm, byte for byte ----
console.log(`1. Downloading ${SITE}${path} ...`);
let got;
try {
  const r = await fetch(`${SITE}${path}`, { redirect: "follow", cache: "no-store" });
  if (!r.ok) stop(`the site answered ${r.status} for ${path}. Is the file uploaded, and is the address copied exactly?`);
  const type = r.headers.get("content-type") || "";
  const body = Buffer.from(await r.arrayBuffer());
  got = { bytes: body.length, sha: sha(body), type };
} catch (e) { stop(`could not download it: ${e.message}`); }
if (got.sha !== want.sha) {
  stop(`the file at that address is NOT this build's kernel.\n  there: ${got.bytes.toLocaleString("en-US")} bytes, sha256 ${got.sha.slice(0, 16)}...\n  here:  ${want.bytes.toLocaleString("en-US")} bytes, sha256 ${want.sha.slice(0, 16)}... (kernel ${version}, ${WASM})\n`
    + `  Upload release/${uploadName} (node tools/release-site.mjs --prepare makes it) and use the address of THAT upload.`);
}
if (!/^application\/wasm\b/.test(got.type)) stop(`the file matches, but the site serves it as "${got.type}", not application/wasm: the browser will refuse to compile it`);
console.log(`   it is this build's kernel ${version}: ${got.bytes.toLocaleString("en-US")} bytes, sha256 ${got.sha.slice(0, 16)}..., served as application/wasm`);
if (flag("--verify-only")) { console.log("\nVerified. Nothing was changed (--verify-only)."); process.exit(0); }
if (opt("--wasm")) stop("--wasm is for --verify-only; a release is always made from vendor/brep-kernel-rust");

// ---- 2. the page and the deploy notes name it ----
const today = new Date().toISOString().slice(0, 10);
let page = readFileSync(PAGE, "utf8");
const line = /const RUST_0132_ASSET = "([^"]*)";/;
const before = line.exec(page);
if (!before) stop(`${PAGE} has no RUST_0132_ASSET line to change`);
if ((page.match(/const RUST_0132_ASSET = /g) || []).length !== 1) stop(`${PAGE} has more than one RUST_0132_ASSET line`);
const nl = page.includes("\r\n") ? "\r\n" : "\n";
if (before[1] !== path) {
  const note = `      // ${today}: kernel ${version} (${want.bytes.toLocaleString("en-US")} bytes, sha256 ${want.sha.slice(0, 8)}...), uploaded and${nl}`
    + `      // checked byte for byte from the live address by tools/release-site.mjs.${nl}`;
  page = page.replace(line, (m) => `${note.trimStart()}      const RUST_0132_ASSET = "${path}";`);
  writeFileSync(PAGE, page);
  let doc = readFileSync(DOC, "utf8");
  const dnl = doc.includes("\r\n") ? "\r\n" : "\n";
  const anchor = "Not host-owned: the SMLib kernel as WebAssembly,";
  if (doc.includes(anchor)) {
    doc = doc.replace(anchor, `  ${today}, kernel ${version}: uploaded to${dnl}  \`${path}\`${dnl}  (${want.bytes.toLocaleString("en-US")} bytes, sha256 ${want.sha.slice(0, 16)}..., downloaded back and checked byte for${dnl}`
      + `  byte by \`tools/release-site.mjs\`, served as application/wasm) and set as \`RUST_0132_ASSET\`.${dnl}${dnl}${anchor}`);
    writeFileSync(DOC, doc);
  }
  console.log(`2. ${PAGE} now points at it (was ${before[1].split("/").pop()}); ${DOC} has the entry.`);
} else console.log(`2. ${PAGE} already points at it.`);

// ---- 3. build ----
console.log("3. Building the site zip (a minute or two) ...");
for (const old of [ZIP, "BREPcode-site.NOT-FOR-UPLOAD.zip"]) if (existsSync(old)) rmSync(old);
const b = spawnSync(process.execPath, ["build-site.mjs"], { encoding: "utf8", maxBuffer: 1 << 28, env: { ...process.env, BREPCODE_RUST_ASSET_VERIFIED: path } });
if (b.status !== 0 || !existsSync(ZIP)) stop(`build-site.mjs failed:\n${((b.stdout || "") + (b.stderr || "")).split(/\r?\n/).slice(-15).join("\n")}`);
for (const must of ["imports: every relative import in the bundle resolves", "preloads: every modulepreload hint names a real file"]) {
  if (!(b.stdout || "").includes(must)) { rmSync(ZIP); stop(`the build did not report "${must}"`); }
}

// ---- 4. the zip itself ----
const zip = await JSZip.loadAsync(readFileSync(ZIP));
const fail = (msg) => { rmSync(ZIP); stop(`${msg}\n  ${ZIP} was removed so it cannot be uploaded by mistake.`); };
const text = async (n) => (zip.file(n) ? zip.file(n).async("string") : fail(`${n} is missing from the zip`));
const bin = async (n) => (zip.file(n) ? zip.file(n).async("nodebuffer") : fail(`${n} is missing from the zip`));
const zpage = await text("index.html");
const named = /const RUST_0132_ASSET = "([^"]*)";/.exec(zpage)?.[1];
if (named !== path) fail(`the page inside the zip names "${named}", not "${path}"`);
if (sha(await bin("vendor/brep-kernel-rust/brep_kernel.js")) !== sha(readFileSync("vendor/brep-kernel-rust/brep_kernel.js"))) fail("the kernel glue inside the zip is not this build's");
if (sha(await bin("vendor/brep-kernel-rust/brep_kernel_bg.wasm")) !== want.sha) fail("the kernel wasm inside the zip is not this build's");
for (const n of ["kernel-worker.js", "sw.js", "version.json", "src/dsl.js", "src/engine.js", "vendor/replicad/replicad_single.wasm", "vendor/brep-stl2step-legacy/brep_kernel_bg.wasm"]) await bin(n);
const files = Object.values(zip.files).filter((f) => !f.dir).length;
const build = JSON.parse(await text("version.json")).build;
console.log(`4. ${ZIP}: ${(statSync(ZIP).size / 1e6).toFixed(1)} MB, ${files} files, "${build}". The page in it names the verified address.`);
console.log(`\nREADY. Give ${ZIP} to Lovable with the prompt in ${DOC}.`);
console.log(`After it is live, check:  ${SITE}/brep/version.json  should say "${build}"`);

// text() for node. In the app, text() draws real glyph outlines from the
// bundled Roboto (viewer/codes.js, makeTextOp) on the exact kernel; that op
// lives in the viewer because the page fetches its font. Tests that build
// code with text() in it (the catalog's name tags, flexi names, lightbox
// letters) read the SAME font files from disk and hand them to the same
// src/textexact.js, so what is tested is what the app builds.

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { exactText } from "../../src/textexact.js";

const ot = createRequire(import.meta.url)("../../node_modules/opentype.js/dist/opentype.js");
const load = (f) => {
  const b = readFileSync(new URL(`../../viewer/fonts/${f}`, import.meta.url));
  return ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
let fonts = null;

export function textOp() {
  return (optsOrText, maybeOpts) => {
    fonts ??= { bold: load("Roboto-Bold.woff"), regular: load("Roboto-Regular.woff") };
    const o = typeof optsOrText === "string" ? { text: optsOrText, ...(maybeOpts || {}) } : (optsOrText || {});
    const s = o.text ?? o.string ?? o.value;
    if (s == null || s === "") throw new Error("text() needs a string");
    return exactText(fonts[o.bold === false ? "regular" : "bold"], String(s), o);
  };
}

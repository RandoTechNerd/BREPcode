// Flat pack: the page's half. Loaded only when it is asked for: by
// brepcode.com/flat-pack or /origami (folders that bounce to ?flatpack=1), or
// by the Toolbox row (lab: Developer mode). Either way the model placed is the
// catalog's own "Flat pack box" (src/catalog/storage/flat-pack-box.js), so its
// dials are the interface and the chat's follow-ups ("no lid", "show it
// folded", "100 mm wide") work on it. The geometry is src/flatpack.js.

export const FAMILY_ID = "flat-pack-box";

// Does this address ask for the flat pack? A location-like { pathname, search, hash }.
// /flat-pack, /flatpack and /origami (and those names as ?x=1 or #x); never
// /m/<name>, which is somebody's saved model.
export function isFlatPackUrl(L = {}) {
  const path = String(L.pathname || ""), search = String(L.search || ""), hash = String(L.hash || "");
  if (/[?&](flatpack|flat-pack|origami)=1(&|$)/i.test(search)) return true;
  if (/^#(flat-?pack|origami)$/i.test(hash)) return true;
  return /(^|\/)(flat-?pack|origami)\/?(index\.html)?$/i.test(path) && !/(^|\/)m\/(flat-?pack|origami)\/?$/i.test(path);
}

// The same address with the flag taken off, so a refresh or a share of the
// page does not open it again over the user's own model.
export function withoutFlatPackFlag(href) {
  const u = new URL(href);
  for (const k of ["flatpack", "flat-pack", "origami"]) u.searchParams.delete(k);
  if (/^#(flat-?pack|origami)$/i.test(u.hash)) u.hash = "";
  return u.pathname + u.search + u.hash;
}

export const isFlatPackCode = (src) => /\bflatPack\s*\(/.test(String(src || ""));

// Mold maker's worker: runs buildMold() off the page so a big part does not
// freeze it. The page passes manifold's URL (a module worker has no import
// map), the triangles and the options; progress and the result come back.
import { buildMold, loadManifold } from "./moldmaker.js";

self.onmessage = async (e) => {
  const { id, tris, opts, manifoldUrl } = e.data;
  try {
    const wasm = await loadManifold(manifoldUrl);
    const res = await buildMold(wasm, tris, opts, (progress, f) => self.postMessage({ id, progress, f }));
    const transfer = [res.a.buffer, res.model.buffer];
    if (res.b) transfer.push(res.b.buffer);
    self.postMessage({ id, result: res }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};

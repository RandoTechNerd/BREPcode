// Filament painting's heavy work (heights, band bodies, 3MF bytes) off the
// page thread. The job code lives in filamentpaint.js (compute) so the tests
// and the no-Worker fallback run exactly the same thing.
import { compute } from "./filamentpaint.js";

self.addEventListener("message", async (e) => {
  const { id, req } = e.data || {};
  if (!id) return;
  try {
    const { result, transfer } = await compute(req, (msg) => self.postMessage({ id, progress: msg }));
    self.postMessage({ id, result }, transfer);
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
});
// a message posted in the same tick as new Worker() can be lost, so the page
// waits for this before it sends anything
self.postMessage({ ready: true });

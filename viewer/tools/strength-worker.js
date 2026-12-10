// Strength Lab's worker: the solver runs here so the window stays alive while it works. It keeps the model
// between messages, so a cut can be verified or refined without cutting the part into cubes again.
import { command } from "../../src/strength.js";

const state = { model: null };
self.onmessage = (e) => {
  const { id, cmd, args } = e.data;
  try {
    self.postMessage({ id, result: command(state, cmd, args, (f, label) => self.postMessage({ id, progress: f, label })) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};

// Heavy imported meshes, off the page's thread.
//
// A 2,092,888-triangle painted bust used to freeze the tab for 30 s before
// its first picture (reading the file), 13 s more straight after ("checking
// the mesh"), and then for nearly all of the 86 s a Simplify took. None of
// that work needs the page, so it happens here and the page stays free to
// turn the view, show progress and cancel (which stops this worker dead).
//
//   page   -> { id, op, args }
//   worker -> { id, progress: { stage, frac } }      any number of times
//   worker -> { id, ok: true, result }  or  { id, ok: false, error }
//
// ops (each also callable directly: the page runs them itself when a worker
// cannot start, and test/meshwork.js drives them in node):
//
//   read     { file | buf, name, ext, prepAbove }
//            -> { objects, colours, total, prep }
//            Parses an STL / OBJ / 3MF into the parts every import route
//            uses. Past `prepAbove` triangles the file is headed for a
//            view-only preview, so the picture is prepared too: prep =
//            { off, parts: [{ normals, triState?, skin? } | null] }, and the
//            parts' positions (and paint) come back ALREADY moved by `off`.
//   health   { parts: [positions] }            -> the inspectMesh() verdict
//   simplify { objects, target }               -> the simplified parts, each
//            with `watertight`, and its paint carried onto the new surface
//   light    { positions, triState?, target }  -> a lighter copy to draw
//            while the view is moving: { positions, normals, triState }
import { parse3MFObjects, parse3MFPartColours, parseModelFile } from "./inventory.js";
import { inspectSoup, flatNormals, plateOffset, shiftInPlace, paintSplit, resamplePaint, lightCopy } from "./meshwork.js";
import { simplifyObjects } from "./simplify.js";

const triCount = (objects) => objects.reduce((n, o) => n + (o.positions?.length || 0) / 9, 0);

export const ops = {
  async read({ file, buf, name, ext, prepAbove = Infinity }, progress = () => {}) {
    progress("opening");
    const bytes = buf || await file.arrayBuffer();
    let objects, colours = [];
    if (ext === "3mf") {
      objects = await parse3MFObjects(bytes, { onProgress: (stage, frac) => progress(stage, typeof frac === "number" && stage === "reading" ? frac : undefined) });
      progress("colours");
      colours = await parse3MFPartColours(bytes, { objects }).catch(() => []);
    } else {
      progress("reading");
      objects = [{ positions: await parseModelFile(name, bytes) }];
    }
    const total = triCount(objects);
    let prep = null;
    if (total > prepAbove && objects.some((o) => o.positions?.length)) {
      progress("preparing");
      const off = plateOffset(objects);
      prep = { off, parts: [] };
      for (const o of objects) {
        shiftInPlace(o.positions, off);
        if (o.paint?.positions) shiftInPlace(o.paint.positions, off);
        if (o.negative) { prep.parts.push(null); continue; }      // a hole to cut, not a part to see
        const part = { normals: flatNormals(o.positions) };
        if (o.paint?.states?.length) {
          const sp = paintSplit(o.positions, o.paint);
          part.triState = sp.triState;
          if (sp.skin) part.skin = { positions: sp.skin.positions, states: sp.skin.states, normals: flatNormals(sp.skin.positions) };
        }
        prep.parts.push(part);
      }
    }
    return { objects, colours, total, prep };
  },

  async health({ parts }, progress = () => {}) {
    progress("checking");
    let total = 0;
    for (const p of parts) total += p.length;
    let coords = parts[0];
    if (parts.length !== 1) {
      coords = new Float32Array(total);
      let at = 0;
      for (const p of parts) { coords.set(p, at); at += p.length; }
    }
    return inspectSoup(coords);
  },

  async simplify({ objects, target }, progress = () => {}) {
    const n = objects.length;
    const slim = await simplifyObjects(objects, target, {
      // decimating is the first two thirds of the wait, checking the rest
      onProgress: (stage, i, of) => progress(stage, (stage === "checking" ? 0.6 : 0) + 0.6 * (i / (of || 1)) * (stage === "checking" ? 0.4 : 1)),
    });
    for (let i = 0; i < n; i++) {
      const src = objects[i], out = slim[i];
      if (out === src || !src.paint?.states?.length) continue;
      progress("colours", 0.85 + 0.15 * (i / n));
      // two extruders loaded with the same colour are one colour to look at:
      // a border between them is not worth dividing triangles along
      const cols = (src.paint.colors || []).map((c) => String(c).toUpperCase());
      const states = src.paint.states.map((s) => { const at = cols[s - 1] ? cols.indexOf(cols[s - 1]) : -1; return at >= 0 ? at + 1 : s; });
      const rp = resamplePaint(src.positions, { positions: src.paint.positions, states }, out.positions);
      slim[i] = { ...out, paint: { positions: rp.positions, states: rp.states, colors: src.paint.colors } };
    }
    return slim;
  },

  async light({ positions, triState = null, target = 300000 }, progress = () => {}) {
    progress("preparing");
    const lc = lightCopy(positions, target, triState);
    return { positions: lc.positions, triState: lc.triState, normals: flatNormals(lc.positions), same: !!lc.same };
  },
};

// every typed array in a reply goes back by transfer, not by copy
function buffersOf(v, out = new Set(), depth = 0) {
  if (!v || typeof v !== "object" || depth > 6) return out;
  if (ArrayBuffer.isView(v)) { if (v.buffer instanceof ArrayBuffer) out.add(v.buffer); return out; }
  if (v instanceof ArrayBuffer) { out.add(v); return out; }
  for (const k of Array.isArray(v) ? v : Object.values(v)) buffersOf(k, out, depth + 1);
  return out;
}

if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  self.onmessage = async (e) => {
    const { id, op, args } = e.data || {};
    try {
      if (!ops[op]) throw new Error(`unknown mesh job "${op}"`);
      let last = 0;
      const result = await ops[op](args, (stage, frac) => {
        const now = Date.now();
        if (frac !== undefined && now - last < 80) return;       // a few a second is plenty
        last = now;
        self.postMessage({ id, progress: { stage, frac } });
      });
      self.postMessage({ id, ok: true, result }, [...buffersOf(result)]);
    } catch (err) {
      self.postMessage({ id, ok: false, error: String(err?.message || err) });
    }
  };
  self.postMessage({ ready: true });
}

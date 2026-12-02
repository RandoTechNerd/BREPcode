// Turns a module grid analysis into an ordered list of constraints for the solver.

export const NOISE_STYLES = ['outline', 'even', 'light', 'dense'];

const STYLE = {
  // Noise left to the code: background modules are whatever the data makes them.
  even: { halo: 1, edgesFirst: false, background: -1 },
  // Background modules asked to be light (or dark), after the picture is served.
  light: { halo: 1, edgesFirst: false, background: 0 },
  dense: { halo: 1, edgesFirst: false, background: 1 },
  // Outlines of the subject first, then a wider clean margin around it.
  outline: { halo: 2, edgesFirst: true, background: -1 },
};

const WEIGHT = { override: 4, figure: 1, halo: 0.4, background: 0.08 };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Index of a module after turning the symbol clockwise `turns` times.
export function rotateIndex(i, size, turns) {
  let x = i % size;
  let y = (i - x) / size;
  for (let r = 0; r < (turns & 3); r++) [x, y] = [size - 1 - y, x];
  return y * size + x;
}

export function rotateGrid(grid, size, turns) {
  const out = new grid.constructor(grid.length);
  for (let i = 0; i < size * size; i++) out[rotateIndex(i, size, turns)] = grid[i];
  return out;
}

/**
 * Builds constraints in symbol coordinates for a symbol that is shown turned
 * `rotation` times clockwise. Overrides are { x, y, dark } in shown coordinates.
 */
export function buildConstraints(analysis, { rotation = 0, noise = 'light', overrides = [], seed = 1 } = {}) {
  const style = STYLE[noise];
  if (!style) throw new RangeError(`noise must be one of ${NOISE_STYLES.join(', ')}`);
  const { size, figure, target, conf, bgTarget, segmented } = analysis;
  const n = size * size;
  const rand = mulberry32(seed * 7919 + rotation);

  const isFig = new Uint8Array(n);
  for (let i = 0; i < n; i++) isFig[i] = figure[i] >= 0.5 ? 1 : 0;

  // Chebyshev distance to the subject, capped.
  const dist = new Uint8Array(n).fill(255);
  if (segmented) {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (isFig[y * size + x]) continue;
        let best = 255;
        for (let dy = -style.halo; dy <= style.halo; dy++) {
          for (let dx = -style.halo; dx <= style.halo; dx++) {
            const xx = x + dx;
            const yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= size || yy >= size || !isFig[yy * size + xx]) continue;
            best = Math.min(best, Math.max(Math.abs(dx), Math.abs(dy)));
          }
        }
        dist[y * size + x] = best;
      }
    }
  }

  const entries = [];
  const add = (shownIdx, t, tier, weight, extra = 0) => {
    entries.push({ shownIdx, t, key: tier + 0.5 * extra + 0.49 * rand(), weight });
  };

  for (let i = 0; i < n; i++) {
    const x = i % size;
    const y = (i - x) / size;
    if (isFig[i]) {
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue;
          if (target[yy * size + xx] !== target[i]) { edge = true; break; }
        }
      }
      const tier = style.edgesFirst && edge ? 4 : 3;
      add(i, target[i], tier, WEIGHT.figure, conf[i]);
    } else if (dist[i] <= style.halo) {
      add(i, bgTarget, 2, WEIGHT.halo, 1 - dist[i] / (style.halo + 1));
    } else if (style.background >= 0) {
      add(i, style.background, 1, WEIGHT.background);
    }
  }
  for (const o of overrides) {
    if (o.x < 0 || o.y < 0 || o.x >= size || o.y >= size) continue;
    add(o.y * size + o.x, o.dark ? 1 : 0, 5, WEIGHT.override);
  }

  entries.sort((a, b) => b.key - a.key);
  const count = entries.length;
  const idx = new Int32Array(count);
  const tgt = new Uint8Array(count);
  const weight = new Float32Array(count);
  // Shown index -> symbol index: undo the rotation.
  entries.forEach((e, k) => {
    idx[k] = rotateIndex(e.shownIdx, size, 4 - (rotation & 3));
    tgt[k] = e.t;
    weight[k] = e.weight;
  });
  return { idx, target: tgt, weight, count };
}

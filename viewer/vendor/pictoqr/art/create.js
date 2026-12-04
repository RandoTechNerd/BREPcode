import { symbolSize, alignmentPositions, checkEcLevel, blockLayout } from '../qr/tables.js';
import { buildTemplate } from '../qr/matrix.js';
import { makeSegment } from '../qr/segments.js';
import { fitVersion, messageBits } from '../qr/encode.js';
import { analyzeImage } from './analyze.js';
import { buildSystem, eliminate, realize } from './solver.js';
import { buildConstraints, rotateGrid, mulberry32, NOISE_STYLES } from './plan.js';

export const DEFAULT_VERSION = 8;

// Module kinds, used by renderers to style patterns differently from data.
export const KIND = { data: 0, finder: 1, alignment: 2, timing: 3, info: 4 };

function kindMap(version) {
  const { size, isFunction } = buildTemplate(version);
  const kind = new Uint8Array(size * size);
  for (let i = 0; i < size * size; i++) if (isFunction[i]) kind[i] = KIND.info;
  for (let i = 0; i < size; i++) {
    kind[6 * size + i] = KIND.timing;
    kind[i * size + 6] = KIND.timing;
  }
  const box = (x0, y0, w, k) => {
    for (let y = y0; y < y0 + w; y++) for (let x = x0; x < x0 + w; x++) kind[y * size + x] = k;
  };
  const align = alignmentPositions(version);
  for (const ay of align) {
    for (const ax of align) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === size - 7) || (ax === size - 7 && ay === 6)) continue;
      box(ax - 2, ay - 2, 5, KIND.alignment);
    }
  }
  box(0, 0, 7, KIND.finder);
  box(size - 7, 0, 7, KIND.finder);
  box(0, size - 7, 7, KIND.finder);
  return kind;
}

// Top-left corners of 7x7 finders / 5x5 alignment patterns in shown coordinates.
function patternBoxes(kind, size, k, w) {
  const boxes = [];
  for (let y = 0; y <= size - w; y++) {
    for (let x = 0; x <= size - w; x++) {
      const i = y * size + x;
      if (kind[i] !== k) continue;
      if ((x > 0 && kind[i - 1] === k) || (y > 0 && kind[i - size] === k)) continue;
      boxes.push({ x, y, size: w });
    }
  }
  return boxes;
}

/** Module kinds and pattern positions for a symbol shown turned `rotation` times clockwise. */
export function patternInfo(version, rotation = 0) {
  const size = symbolSize(version);
  const kind = rotateGrid(kindMap(version), size, rotation);
  return {
    kind,
    finders: patternBoxes(kind, size, KIND.finder, 7),
    alignments: patternBoxes(kind, size, KIND.alignment, 5),
  };
}

function resolveVersion(version, segment, ecl) {
  const min = fitVersion(segment, ecl, 1);
  if (version === undefined || version === null || version === 'auto') {
    return Math.max(DEFAULT_VERSION, Math.min(40, min + 2));
  }
  if (version < min) {
    throw new RangeError(`This text needs at least version ${min} at level ${ecl} (asked for ${version})`);
  }
  return version;
}

/**
 * Makes one picture QR code.
 *
 * @param {object} o
 * @param {string} o.text            What the code says (usually a URL).
 * @param {{width:number,height:number,data:Uint8Array|Uint8ClampedArray}} [o.image]  RGBA pixels.
 * @param {object} [o.analysis]      Result of analyzeImage(), to reuse between calls.
 * @param {number|'auto'} [o.version=8]
 * @param {'L'|'M'|'Q'|'H'} [o.ecl='L']  L leaves the most room for the picture.
 * @param {'outline'|'even'|'light'|'dense'} [o.noise='light']
 * @param {number|'auto'} [o.rotation='auto']  Quarter turns clockwise.
 * @param {number|'auto'} [o.mask='auto']
 * @param {'random'|'pad'} [o.fill='random']  Free bits nobody asked for: seeded noise, or standard padding (can show stripes).
 * @param {{x:number,y:number,dark:boolean}[]} [o.overrides]  Retouched modules (shown coordinates).
 * @param {number} [o.seed=1]
 * Image placement options (scale, offsetX, offsetY, background, tolerance, crop, threshold, invert)
 * are passed to analyzeImage().
 */
export function createArtQR(o) {
  const {
    text, image, analysis: given, version: askedVersion, ecl = 'L', noise = 'light',
    rotation = 'auto', mask = 'auto', fill = 'random', overrides = [], seed = 1, mode = 'auto',
    ...imageOptions
  } = o;
  if (typeof text !== 'string' || text.length === 0) throw new TypeError('text is required');
  checkEcLevel(ecl);
  if (!NOISE_STYLES.includes(noise)) throw new RangeError(`noise must be one of ${NOISE_STYLES.join(', ')}`);
  const segment = makeSegment(text, mode);
  const version = resolveVersion(askedVersion, segment, ecl);
  const size = symbolSize(version);
  const analysis = given && given.size === size ? given : analyzeImage(requireImage(image), { size, ...imageOptions });
  const msg = messageBits(segment, version, ecl);
  const sys = buildSystem(version, ecl, msg);

  const rotations = rotation === 'auto' ? [0, 1, 2, 3] : [rotation & 3];
  const masks = mask === 'auto' ? [0, 1, 2, 3, 4, 5, 6, 7] : [mask];
  const candidates = [];
  const elims = new Map();
  for (const r of rotations) {
    const cons = buildConstraints(analysis, { rotation: r, noise, overrides, seed });
    const elim = eliminate(sys, cons);
    elims.set(r, elim);
    for (const m of masks) candidates.push({ rotation: r, mask: m, score: elim.total ? elim.scores[m] / elim.total : 1 });
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];
  const elim = elims.get(best.rotation);
  const sym = realize(sys, elim, best.mask, { fill, random: mulberry32(seed) });

  const modules = rotateGrid(sym.modules, size, best.rotation);
  const { kind, finders, alignments } = patternInfo(version, best.rotation);

  let figTotal = 0;
  let figHit = 0;
  for (let i = 0; i < size * size; i++) {
    if (analysis.figure[i] < 0.5) continue;
    figTotal++;
    if (modules[i] === analysis.target[i]) figHit++;
  }
  const conflicts = overrides.filter((ov) => modules[ov.y * size + ov.x] !== (ov.dark ? 1 : 0));
  const freeBits = blockLayout(version, ecl).dataCodewords * 8 - msg.length;

  return {
    text,
    version,
    ecl,
    mask: best.mask,
    rotation: best.rotation,
    noise,
    seed,
    size,
    modules,
    kind,
    finders,
    alignments,
    analysis,
    stats: {
      fidelity: figTotal ? figHit / figTotal : 1,
      score: best.score,
      freeBits,
      controlledBits: elim.rank,
      messageBits: msg.length,
    },
    conflicts,
    candidates,
  };
}

/** One code per noise style from the same picture, for picking the one that looks best. */
export function createVariants(o) {
  const segment = makeSegment(o.text, o.mode || 'auto');
  const ecl = o.ecl || 'L';
  const version = resolveVersion(o.version, segment, ecl);
  const size = symbolSize(version);
  const { image, version: _v, ...rest } = o;
  const analysis = o.analysis && o.analysis.size === size ? o.analysis : analyzeImage(requireImage(image), { size, ...rest });
  const styles = o.styles || NOISE_STYLES;
  return styles.map((noise) => createArtQR({ ...rest, version, analysis, noise }));
}

function requireImage(image) {
  if (!image) throw new TypeError('image is required (an RGBA { width, height, data } object)');
  return image;
}

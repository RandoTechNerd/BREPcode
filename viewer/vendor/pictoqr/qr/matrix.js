import { alignmentPositions, symbolSize, EC_FORMAT_BITS } from './tables.js';

// Modules are stored row-major: index = y * size + x, 1 = dark.

const templateCache = new Map();

// Function patterns for a version. Format areas are reserved but left light.
export function buildTemplate(version) {
  let cached = templateCache.get(version);
  if (cached) return cached;
  const size = symbolSize(version);
  const modules = new Uint8Array(size * size);
  const isFunction = new Uint8Array(size * size);
  const set = (x, y, dark) => {
    const i = y * size + x;
    modules[i] = dark ? 1 : 0;
    isFunction[i] = 1;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }

  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(x, y, d !== 2 && d !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);

  const align = alignmentPositions(version);
  const n = align.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          set(align[i] + dx, align[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  writeFormat(modules, isFunction, size, 0);

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = (bits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit);
      set(b, a, bit);
    }
  }

  cached = { version, size, modules, isFunction, order: placementOrder(size, isFunction) };
  templateCache.set(version, cached);
  return cached;
}

export function formatBits(ecl, mask) {
  const data = (EC_FORMAT_BITS[ecl] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

// Writes the 15 format bits twice plus the always-dark module.
// With isFunction given, also marks those modules as function patterns.
export function writeFormat(modules, isFunction, size, bits) {
  const set = (x, y, bit) => {
    const i = y * size + x;
    modules[i] = bit;
    if (isFunction) isFunction[i] = 1;
  };
  const bit = (i) => (bits >>> i) & 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, 1);
}

// Module indices in the order codeword bits are placed (zigzag, two columns at a time).
export function placementOrder(size, isFunction) {
  const order = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const y = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const i = y * size + right - j;
        if (!isFunction[i]) order.push(i);
      }
    }
  }
  return order;
}

export function maskBit(mask, x, y) {
  switch (mask) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    case 7: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    default: throw new RangeError(`Mask must be 0..7, got ${mask}`);
  }
}

// Places interleaved codewords into a copy of the template, applies the mask and format bits.
export function assemble(version, ecl, mask, codewords) {
  const t = buildTemplate(version);
  const { size, order } = t;
  const modules = t.modules.slice();
  const totalBits = codewords.length * 8;
  for (let k = 0; k < order.length; k++) {
    const i = order[k];
    const bit = k < totalBits ? (codewords[k >>> 3] >>> (7 - (k & 7))) & 1 : 0;
    modules[i] = bit ^ (maskBit(mask, i % size, Math.floor(i / size)) ? 1 : 0);
  }
  writeFormat(modules, null, size, formatBits(ecl, mask));
  return { version, ecl, mask, size, modules, isFunction: t.isFunction };
}

// Mask penalty from the standard (lower is better). Used for plain codes only.
export function penaltyScore(modules, size) {
  let score = 0;
  const at = (x, y) => modules[y * size + x];
  const line = (get) => {
    let runColor = -1;
    let run = 0;
    for (let i = 0; i < size; i++) {
      const c = get(i);
      if (c === runColor) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else {
        runColor = c;
        run = 1;
      }
    }
    // Finder-like 1:1:3:1:1 with four light modules on one side; outside the symbol counts as light.
    for (let i = -4; i < size; i++) {
      const v = (k) => (k < 0 || k >= size ? 0 : get(k));
      const p = [1, 0, 1, 1, 1, 0, 1];
      let core = true;
      for (let k = 0; k < 7 && core; k++) if (v(i + k) !== p[k]) core = false;
      if (!core) continue;
      const before = v(i - 1) === 0 && v(i - 2) === 0 && v(i - 3) === 0 && v(i - 4) === 0;
      const after = v(i + 7) === 0 && v(i + 8) === 0 && v(i + 9) === 0 && v(i + 10) === 0;
      if (before || after) score += 40;
    }
  };
  for (let y = 0; y < size; y++) line((x) => at(x, y));
  for (let x = 0; x < size; x++) line((y) => at(x, y));
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = at(x, y);
      if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) score += 3;
    }
  }
  let dark = 0;
  for (const m of modules) dark += m;
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  return score + Math.max(0, k) * 10;
}

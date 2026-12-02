// Data segments: numeric, alphanumeric and byte (UTF-8) modes.

const ALNUM_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export const MODES = {
  numeric: { indicator: 0b0001, countBits: [10, 12, 14] },
  alphanumeric: { indicator: 0b0010, countBits: [9, 11, 13] },
  byte: { indicator: 0b0100, countBits: [8, 16, 16] },
};

export function countBits(mode, version) {
  return MODES[mode].countBits[version <= 9 ? 0 : version <= 26 ? 1 : 2];
}

function pushBits(out, value, n) {
  for (let i = n - 1; i >= 0; i--) out.push((value >>> i) & 1);
}

export function bestMode(text) {
  if (/^[0-9]*$/.test(text)) return 'numeric';
  if ([...text].every((c) => ALNUM_CHARS.includes(c))) return 'alphanumeric';
  return 'byte';
}

// Returns the payload bits (without mode indicator and count) and the character count.
export function makeSegment(text, mode = 'auto') {
  if (mode === 'auto') mode = bestMode(text);
  const bits = [];
  if (mode === 'numeric') {
    if (!/^[0-9]*$/.test(text)) throw new Error('Numeric mode accepts digits only');
    for (let i = 0; i < text.length; i += 3) {
      const chunk = text.slice(i, i + 3);
      pushBits(bits, parseInt(chunk, 10), chunk.length * 3 + 1);
    }
    return { mode, count: text.length, bits };
  }
  if (mode === 'alphanumeric') {
    const vals = [...text].map((c) => {
      const v = ALNUM_CHARS.indexOf(c);
      if (v < 0) throw new Error(`Character "${c}" is not allowed in alphanumeric mode`);
      return v;
    });
    for (let i = 0; i + 1 < vals.length; i += 2) pushBits(bits, vals[i] * 45 + vals[i + 1], 11);
    if (vals.length % 2) pushBits(bits, vals[vals.length - 1], 6);
    return { mode, count: vals.length, bits };
  }
  if (mode === 'byte') {
    const bytes = new TextEncoder().encode(text);
    for (const b of bytes) pushBits(bits, b, 8);
    return { mode, count: bytes.length, bits };
  }
  throw new Error(`Unknown mode ${mode}`);
}

export function segmentLength(segment, version) {
  const cc = countBits(segment.mode, version);
  if (segment.count >= 1 << cc) return Infinity;
  return 4 + cc + segment.bits.length;
}

// Mode indicator + character count + payload.
export function segmentBits(segment, version) {
  const out = [];
  pushBits(out, MODES[segment.mode].indicator, 4);
  pushBits(out, segment.count, countBits(segment.mode, version));
  for (const b of segment.bits) out.push(b);
  return out;
}

export function bitsToBytes(bits, byteLength) {
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < bits.length; i++) if (bits[i]) bytes[i >>> 3] |= 0x80 >>> (i & 7);
  return bytes;
}

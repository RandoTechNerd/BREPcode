import { blockLayout, interleaveMap, checkEcLevel, EC_LEVELS } from './tables.js';
import { rsRemainder } from './reedsolomon.js';
import { makeSegment, segmentLength, segmentBits, bitsToBytes } from './segments.js';
import { assemble, penaltyScore, buildTemplate, maskBit, formatBits } from './matrix.js';

// Smallest version in [minVersion, 40] that holds the segment at this level.
export function fitVersion(segment, ecl, minVersion = 1) {
  for (let v = minVersion; v <= 40; v++) {
    if (segmentLength(segment, v) <= blockLayout(v, ecl).dataCodewords * 8) return v;
  }
  throw new RangeError('Text is too long for a QR code at this error correction level');
}

// Message bits as a decoder reads them: segment, then the terminator (as much as fits).
export function messageBits(segment, version, ecl) {
  const capacity = blockLayout(version, ecl).dataCodewords * 8;
  const bits = segmentBits(segment, version);
  if (bits.length > capacity) throw new RangeError(`Text does not fit in version ${version}-${ecl}`);
  const terminator = Math.min(4, capacity - bits.length);
  for (let i = 0; i < terminator; i++) bits.push(0);
  return bits;
}

// Adds ECC to each block and interleaves. dataBytes is the full data codeword stream.
export function buildCodewords(layout, dataBytes) {
  const blocks = layout.blocks.map((b) => {
    const data = dataBytes.subarray(b.dataOffset, b.dataOffset + b.dataLen);
    const block = new Uint8Array(b.dataLen + b.eccLen);
    block.set(data);
    block.set(rsRemainder(data, b.eccLen), b.dataLen);
    return block;
  });
  return interleaveMap(layout).map(([bi, i]) => blocks[bi][i]);
}

// A standard QR code (no picture). Handy for plain codes and for testing the core.
export function encodeText(text, { ecl = 'M', version = 'auto', mask = 'auto', mode = 'auto', minVersion = 1 } = {}) {
  checkEcLevel(ecl);
  const segment = makeSegment(text, mode);
  const v = version === 'auto' ? fitVersion(segment, ecl, minVersion) : version;
  const layout = blockLayout(v, ecl);
  const bits = messageBits(segment, v, ecl);
  while (bits.length % 8) bits.push(0);
  const data = bitsToBytes(bits, layout.dataCodewords);
  for (let i = bits.length / 8, pad = 0xec; i < layout.dataCodewords; i++, pad ^= 0xec ^ 0x11) data[i] = pad;
  const codewords = buildCodewords(layout, data);
  if (mask !== 'auto') return assemble(v, ecl, mask, codewords);
  let best = null;
  for (let m = 0; m < 8; m++) {
    const sym = assemble(v, ecl, m, codewords);
    const score = penaltyScore(sym.modules, sym.size);
    if (!best || score < best.score) best = { score, sym };
  }
  return best.sym;
}

// Reads format info, unmasks and de-interleaves a module matrix. No error correction:
// meant for inspecting clean symbols (our own output, or a clean SVG from elsewhere).
export function readSymbol(modules, size) {
  const version = (size - 17) / 4;
  const t = buildTemplate(version);
  let fmt = 0;
  const at = (x, y) => modules[y * size + x];
  const reads = [];
  for (let i = 0; i <= 5; i++) reads.push([8, i]);
  reads.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) reads.push([14 - i, 8]);
  reads.forEach(([x, y], i) => { fmt |= at(x, y) << i; });
  let found = null;
  for (const ecl of EC_LEVELS) {
    for (let m = 0; m < 8; m++) {
      const bits = formatBits(ecl, m);
      let diff = bits ^ fmt;
      let dist = 0;
      while (diff) { dist += diff & 1; diff >>>= 1; }
      if (!found || dist < found.dist) found = { ecl, mask: m, dist };
    }
  }
  const { ecl, mask } = found;
  const layout = blockLayout(version, ecl);
  const codewords = new Uint8Array(layout.rawCodewords);
  t.order.forEach((i, k) => {
    if (k >= codewords.length * 8) return;
    const bit = at(i % size, Math.floor(i / size)) ^ (maskBit(mask, i % size, Math.floor(i / size)) ? 1 : 0);
    if (bit) codewords[k >>> 3] |= 0x80 >>> (k & 7);
  });
  const blocks = layout.blocks.map((b) => new Uint8Array(b.dataLen + b.eccLen));
  interleaveMap(layout).forEach(([bi, i], k) => { blocks[bi][i] = codewords[k]; });
  const data = new Uint8Array(layout.dataCodewords);
  layout.blocks.forEach((b, bi) => data.set(blocks[bi].subarray(0, b.dataLen), b.dataOffset));
  const eccOk = layout.blocks.every((b, bi) => {
    const ecc = rsRemainder(blocks[bi].subarray(0, b.dataLen), b.eccLen);
    return ecc.every((v, i) => v === blocks[bi][b.dataLen + i]);
  });
  return { version, ecl, mask, formatDistance: found.dist, data, eccOk, layout };
}

// QR code constants from ISO/IEC 18004.

export const EC_LEVELS = ['L', 'M', 'Q', 'H'];

// Two bits stored in the format information for each error correction level.
export const EC_FORMAT_BITS = { L: 1, M: 0, Q: 3, H: 2 };

// Error correction codewords per block, indexed by version (index 0 unused).
const ECC_PER_BLOCK = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};

// Number of Reed-Solomon blocks, indexed by version (index 0 unused).
const NUM_BLOCKS = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

export function checkVersion(version) {
  if (!Number.isInteger(version) || version < 1 || version > 40) {
    throw new RangeError(`QR version must be an integer 1..40, got ${version}`);
  }
}

export function checkEcLevel(ecl) {
  if (!EC_LEVELS.includes(ecl)) throw new RangeError(`Error correction level must be one of L, M, Q, H, got ${ecl}`);
}

export function symbolSize(version) {
  return version * 4 + 17;
}

// Modules available for codewords and remainder bits, after all function patterns.
export function rawDataModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

// Centre coordinates of the alignment patterns along one axis.
export function alignmentPositions(version) {
  if (version === 1) return [];
  const numAlign = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + numAlign * 3 + 5) / (numAlign * 4 - 4)) * 2;
  const result = [6];
  for (let pos = symbolSize(version) - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
  return result;
}

// Block layout: short blocks come first, long blocks carry one extra data codeword.
export function blockLayout(version, ecl) {
  checkVersion(version);
  checkEcLevel(ecl);
  const numBlocks = NUM_BLOCKS[ecl][version];
  const eccLen = ECC_PER_BLOCK[ecl][version];
  const rawCodewords = Math.floor(rawDataModules(version) / 8);
  const numShort = numBlocks - (rawCodewords % numBlocks);
  const shortLen = Math.floor(rawCodewords / numBlocks);
  const blocks = [];
  let dataOffset = 0;
  for (let i = 0; i < numBlocks; i++) {
    const dataLen = shortLen - eccLen + (i < numShort ? 0 : 1);
    blocks.push({ dataLen, eccLen, dataOffset });
    dataOffset += dataLen;
  }
  return { blocks, eccLen, rawCodewords, dataCodewords: dataOffset };
}

export function dataCapacityBits(version, ecl) {
  return blockLayout(version, ecl).dataCodewords * 8;
}

// For each interleaved codeword: which block it belongs to and its index inside that block.
export function interleaveMap(layout) {
  const { blocks, eccLen } = layout;
  const maxData = Math.max(...blocks.map((b) => b.dataLen));
  const map = [];
  for (let i = 0; i < maxData; i++) {
    blocks.forEach((b, bi) => {
      if (i < b.dataLen) map.push([bi, i]);
    });
  }
  for (let i = 0; i < eccLen; i++) {
    blocks.forEach((b, bi) => map.push([bi, b.dataLen + i]));
  }
  return map;
}

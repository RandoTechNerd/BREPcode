// Picture QR solver (the "QArt" technique, after Russ Cox).
//
// A decoder stops reading at the 0000 terminator, so every data bit after the message is
// free. Reed-Solomon is linear over GF(2) (XOR and multiplication by a GF(256) constant
// are both bit-linear), so each codeword bit of a block, data and ECC alike, is
//     bit = constant XOR (row . freeBits).
// Each module the picture wants dark or light becomes one linear equation. We add them
// in priority order with Gaussian elimination and keep every equation that is independent
// of the ones before it. The result is a fully valid QR code whose most important
// modules match the picture exactly.

import { blockLayout, interleaveMap } from '../qr/tables.js';
import { buildTemplate, maskBit, assemble } from '../qr/matrix.js';
import { rsRemainder, gfMul } from '../qr/reedsolomon.js';
import { buildCodewords } from '../qr/encode.js';

function parity32(v) {
  v ^= v >>> 16;
  v ^= v >>> 8;
  v ^= v >>> 4;
  v ^= v >>> 2;
  v ^= v >>> 1;
  return v & 1;
}

/** Linear structure of one (version, level, message). Independent of picture, rotation and mask. */
export function buildSystem(version, ecl, msgBits) {
  const layout = blockLayout(version, ecl);
  const t = buildTemplate(version);
  const { size, order } = t;
  const imap = interleaveMap(layout);
  const m = msgBits.length;
  if (m > layout.dataCodewords * 8) throw new RangeError('Message does not fit');

  const modBlock = new Int16Array(size * size).fill(-1);
  const modPos = new Int32Array(size * size).fill(-1);
  for (let k = 0; k < imap.length * 8; k++) {
    const [bi, ci] = imap[k >>> 3];
    modBlock[order[k]] = bi;
    modPos[order[k]] = ci * 8 + (k & 7);
  }

  // Bit k = module value (mask bit) under mask k.
  const maskBits = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (let k = 0; k < 8; k++) if (maskBit(k, x, y)) v |= 1 << k;
      maskBits[y * size + x] = v;
    }
  }

  // Value of every module that is not a codeword bit (patterns, format, remainder), per mask.
  const fixedMasks = new Uint8Array(size * size);
  const zeros = new Uint8Array(layout.rawCodewords);
  for (let k = 0; k < 8; k++) {
    const sym = assemble(version, ecl, k, zeros);
    for (let i = 0; i < size * size; i++) if (modBlock[i] < 0 && sym.modules[i]) fixedMasks[i] |= 1 << k;
  }

  const blocks = layout.blocks.map((b) => {
    const n = b.dataLen + b.eccLen;
    const start = b.dataOffset * 8;
    const firstFree = Math.max(0, Math.min(b.dataLen * 8, m - start));
    const nVars = b.dataLen * 8 - firstFree;
    const W = Math.max(1, (nVars + 31) >>> 5);

    const data = new Uint8Array(b.dataLen);
    for (let q = 0; q < firstFree; q++) if (msgBits[start + q]) data[q >>> 3] |= 0x80 >>> (q & 7);
    const constCw = new Uint8Array(n);
    constCw.set(data);
    constCw.set(rsRemainder(data, b.eccLen), b.dataLen);

    // ECC produced by a single data byte of value 1 at each position.
    const impulse = [];
    for (let i = 0; i < b.dataLen; i++) {
      const unit = new Uint8Array(b.dataLen);
      unit[i] = 1;
      impulse.push(rsRemainder(unit, b.eccLen));
    }

    const rows = new Uint32Array(n * 8 * W);
    for (let j = 0; j < nVars; j++) {
      const q = firstFree + j;
      const word = j >>> 5;
      const bit = 1 << (j & 31);
      rows[q * W + word] |= bit;
      const val = 0x80 >>> (q & 7);
      const imp = impulse[q >>> 3];
      for (let e = 0; e < b.eccLen; e++) {
        const v = gfMul(imp[e], val);
        if (!v) continue;
        for (let s = 0; s < 8; s++) {
          if (v & (0x80 >>> s)) rows[((b.dataLen + e) * 8 + s) * W + word] |= bit;
        }
      }
    }
    return { ...b, n, start, firstFree, nVars, W, constCw, rows };
  });

  return { version, ecl, size, layout, msgBits, modBlock, modPos, maskBits, fixedMasks, blocks };
}

/**
 * Adds constraints in the given order. cons = { idx, target, weight, count }.
 * Pivot choice depends only on the order, not the mask, so all 8 masks are scored in
 * one pass by carrying an 8-bit right-hand side (bit k = mask k).
 */
export function eliminate(sys, cons) {
  const state = sys.blocks.map((b) => ({
    basis: new Uint32Array(b.nVars * b.W),
    has: new Uint8Array(b.nVars),
    rhs: new Uint8Array(b.nVars),
    rank: 0,
  }));
  const scores = new Float64Array(8);
  let total = 0;
  let maxW = 1;
  for (const b of sys.blocks) maxW = Math.max(maxW, b.W);
  const tmp = new Uint32Array(maxW);

  for (let c = 0; c < cons.count; c++) {
    const idx = cons.idx[c];
    const t = cons.target[c];
    const w = cons.weight[c];
    total += w;
    const bi = sys.modBlock[idx];
    if (bi < 0) {
      const fixed = t ? sys.fixedMasks[idx] : ~sys.fixedMasks[idx] & 0xff;
      for (let k = 0; k < 8; k++) if ((fixed >>> k) & 1) scores[k] += w;
      continue;
    }
    const B = sys.blocks[bi];
    const S = state[bi];
    const W = B.W;
    const p = sys.modPos[idx];
    const constBit = (B.constCw[p >>> 3] >>> (7 - (p & 7))) & 1;
    let rhs = (t ^ constBit ? 0xff : 0) ^ sys.maskBits[idx];
    tmp.set(B.rows.subarray(p * W, p * W + W));
    let accepted = false;
    for (let wi = W - 1; wi >= 0 && !accepted; wi--) {
      while (tmp[wi] !== 0) {
        const piv = (wi << 5) + 31 - Math.clz32(tmp[wi]);
        if (!S.has[piv]) {
          S.basis.set(tmp.subarray(0, W), piv * W);
          S.has[piv] = 1;
          S.rhs[piv] = rhs;
          S.rank++;
          accepted = true;
          break;
        }
        const off = piv * W;
        for (let u = 0; u <= wi; u++) tmp[u] ^= S.basis[off + u];
        rhs ^= S.rhs[piv];
      }
    }
    if (accepted) {
      for (let k = 0; k < 8; k++) scores[k] += w;
    } else {
      // Dependent: its value is already fixed; it matches under masks where the residual is 0.
      for (let k = 0; k < 8; k++) if (!((rhs >>> k) & 1)) scores[k] += w;
    }
  }
  return { state, scores, total, rank: state.reduce((a, s) => a + s.rank, 0) };
}

// Standard padding (0xEC, 0x11, ...) for free bits that no constraint pinned down.
function padBit(g, m) {
  const firstPadByte = Math.ceil(m / 8);
  const byte = g >>> 3;
  if (byte < firstPadByte) return 0;
  const pad = (byte - firstPadByte) % 2 === 0 ? 0xec : 0x11;
  return (pad >>> (7 - (g & 7))) & 1;
}

/** Solves for the free bits under one mask and returns the finished symbol. */
export function realize(sys, elim, mask, { fill = 'random', random = Math.random } = {}) {
  const { layout, msgBits } = sys;
  const m = msgBits.length;
  const data = new Uint8Array(layout.dataCodewords);
  for (let g = 0; g < m; g++) if (msgBits[g]) data[g >>> 3] |= 0x80 >>> (g & 7);

  sys.blocks.forEach((B, bi) => {
    const S = elim.state[bi];
    const W = B.W;
    const x = new Uint32Array(W);
    for (let j = 0; j < B.nVars; j++) {
      if (S.has[j]) continue;
      const g = B.start + B.firstFree + j;
      const v = fill === 'random' ? (random() < 0.5 ? 1 : 0) : padBit(g, m);
      if (v) x[j >>> 5] |= 1 << (j & 31);
    }
    // Pivot rows only touch lower bits, so solving in ascending order is back-substitution.
    for (let j = 0; j < B.nVars; j++) {
      if (!S.has[j]) continue;
      const off = j * W;
      let par = 0;
      for (let u = 0; u < W; u++) par ^= parity32(S.basis[off + u] & x[u]);
      if (((S.rhs[j] >>> mask) & 1) ^ par) x[j >>> 5] |= 1 << (j & 31);
    }
    for (let j = 0; j < B.nVars; j++) {
      if ((x[j >>> 5] >>> (j & 31)) & 1) {
        const g = B.start + B.firstFree + j;
        data[g >>> 3] |= 0x80 >>> (g & 7);
      }
    }
  });

  return assemble(sys.version, sys.ecl, mask, buildCodewords(layout, data));
}

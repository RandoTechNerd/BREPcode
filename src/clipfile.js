// The two files a clip can be: an MP4 round frames the browser has already
// compressed (WebCodecs), and a GIF made here. No DOM: test/clipfile.js.

const enc = new TextEncoder();
const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], u16 = (v) => [(v >>> 8) & 255, v & 255];
function box(type, ...parts) {
  const body = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p))), n = 8 + body.reduce((s, b) => s + b.length, 0);
  const out = new Uint8Array(n);
  out.set(u32(n)); out.set(enc.encode(type), 4);
  let o = 8;
  for (const b of body) { out.set(b, o); o += b.length; }
  return out;
}
const full = (type, version, flags, ...parts) => box(type, [version, ...u32(flags).slice(1)], ...parts);
const UNIT = [...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x10000), ...u32(0), ...u32(0), ...u32(0), ...u32(0x40000000)];

// chunks: [{ data: Uint8Array, key: bool }] in order, one frame each.
// codec: what was configured ("avc1.…", "vp09.…"), description: its avcC.
export function mp4({ chunks, width, height, fps, codec, description }) {
  const n = chunks.length, avc = codec.startsWith("avc1");
  const conf = avc ? box("avcC", description) : (() => {
    const [, prof, level, depth] = codec.split(".").map(Number);
    return full("vpcC", 1, 0, [prof, level, (depth << 4) | (1 << 1), 1, 13, 1, 0, 0]);   // 4:2:0, sRGB
  })();
  const entry = box(avc ? "avc1" : "vp09", [0, 0, 0, 0, 0, 0], u16(1), new Uint8Array(16), u16(width), u16(height), u32(0x480000), u32(0x480000), u32(0), u16(1), new Uint8Array(32), u16(24), [255, 255],
    conf, box("colr", enc.encode("nclx"), u16(1), u16(1), u16(1), [0]));
  const sizes = chunks.flatMap((c) => u32(c.data.length)), keys = chunks.flatMap((c, i) => (c.key ? u32(i + 1) : []));
  const table = (at) => box("stbl", full("stsd", 0, 0, u32(1), entry), full("stts", 0, 0, u32(1), u32(n), u32(1)), full("stss", 0, 0, u32(keys.length / 4), keys),
    full("stsc", 0, 0, u32(1), u32(1), u32(n), u32(1)), full("stsz", 0, 0, u32(0), u32(n), sizes), full("stco", 0, 0, u32(1), u32(at)));
  const ftyp = box("ftyp", enc.encode("isom"), u32(512), enc.encode(avc ? "isomiso2avc1mp41" : "isomiso2mp41"));
  const moov = (at) => box("moov", full("mvhd", 0, 0, u32(0), u32(0), u32(fps), u32(n), u32(0x10000), u16(0x100), new Uint8Array(10), UNIT, new Uint8Array(24), u32(2)),
    box("trak", full("tkhd", 0, 3, u32(0), u32(0), u32(1), u32(0), u32(n), new Uint8Array(8), u16(0), u16(0), u16(0), u16(0), UNIT, u32(width * 65536), u32(height * 65536)),
      box("mdia", full("mdhd", 0, 0, u32(0), u32(0), u32(fps), u32(n), u16(0x55c4), u16(0)), full("hdlr", 0, 0, u32(0), enc.encode("vide"), new Uint8Array(12), enc.encode("Video\0")),
        box("minf", full("vmhd", 0, 1, new Uint8Array(8)), box("dinf", full("dref", 0, 0, u32(1), full("url ", 0, 1))), table(at)))));
  // the index goes in front, so it starts playing before it has all arrived
  const at = ftyp.length + moov(0).length + 8;
  return joinBytes([ftyp, moov(at), box("mdat", ...chunks.map((c) => c.data))]);
}
export function joinBytes(list) {
  const out = new Uint8Array(list.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of list) { out.set(b, o); o += b.length; }
  return out;
}

// ------------------------------------------------------------------------ GIF
// One palette for the whole clip (so nothing flickers), and each frame is only
// the part of the picture that changed.
export function gifWriter({ width, height, delay }) {
  const parts = [];
  let lut = null, palette = null, seen = null;
  const CLEAR = 255;
  function learn(frames) {
    // median cut over 5-bit colours
    const count = new Uint32Array(32768);
    for (const f of frames) for (let i = 0; i < f.length; i += 4) count[((f[i] >> 3) << 10) | ((f[i + 1] >> 3) << 5) | (f[i + 2] >> 3)]++;
    const all = [];
    for (let k = 0; k < 32768; k++) if (count[k]) all.push([k >> 10, (k >> 5) & 31, k & 31, Math.sqrt(count[k])]);
    let boxes = [all];
    while (boxes.length < 255) {
      let best = -1, score = 0, axis = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        for (let a = 0; a < 3; a++) {
          let lo = 32, hi = -1, w = 0;
          for (const c of b) { lo = Math.min(lo, c[a]); hi = Math.max(hi, c[a]); w += c[3]; }
          const s = (hi - lo) * Math.sqrt(w);
          if (hi > lo && s > score) { score = s; best = i; axis = a; }
        }
      });
      if (best < 0) break;
      const b = boxes[best].sort((p, q) => p[axis] - q[axis]), half = b.reduce((s, c) => s + c[3], 0) / 2;
      let cut = 0, w = 0;
      while (cut < b.length - 2 && w + b[cut][3] < half) w += b[cut++][3];
      boxes.splice(best, 1, b.slice(0, cut + 1), b.slice(cut + 1));
    }
    palette = boxes.map((b) => { let r = 0, g = 0, l = 0, w = 0; for (const c of b) { r += c[0] * c[3]; g += c[1] * c[3]; l += c[2] * c[3]; w += c[3]; } return [r, g, l].map((x) => Math.min(255, Math.round((x / w) * 255 / 31))); });
    lut = new Int16Array(32768).fill(-1);
  }
  const near = (k) => {
    if (lut[k] >= 0) return lut[k];
    const r = ((k >> 10) * 255) / 31, g = (((k >> 5) & 31) * 255) / 31, b = ((k & 31) * 255) / 31;
    let at = 0, d = Infinity;
    palette.forEach((p, i) => { const e = (p[0] - r) ** 2 * 2 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2; if (e < d) { d = e; at = i; } });
    return (lut[k] = at);
  };
  return {
    learn,
    add(rgba) {
      if (!palette) learn([rgba]);
      const px = new Uint8Array(width * height);
      let x0 = width, y0 = height, x1 = -1, y1 = -1;
      for (let i = 0, p = 0; p < px.length; i += 4, p++) {
        const c = near(((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3));
        px[p] = c;
        if (!seen || seen[p] !== c) { const x = p % width, y = (p / width) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
      const w = x1 - x0 + 1, h = y1 - y0 + 1, cut = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y + y0) * width + x + x0; cut[y * w + x] = seen && seen[p] === px[p] ? CLEAR : px[p]; }
      seen = px;
      const le = (v) => [v & 255, v >> 8];
      parts.push(Uint8Array.from([0x21, 0xf9, 4, 0x05, ...le(delay), CLEAR, 0, 0x2c, ...le(x0), ...le(y0), ...le(w), ...le(h), 0, 8]), lzw(cut), Uint8Array.of(0));
    },
    done() {
      const le = (v) => [v & 255, v >> 8], table = new Uint8Array(768);
      palette.forEach((p, i) => table.set(p, i * 3));
      return joinBytes([enc.encode("GIF89a"), Uint8Array.from([...le(width), ...le(height), 0xf7, 0, 0]), table,
        Uint8Array.from([0x21, 0xff, 11]), enc.encode("NETSCAPE2.0"), Uint8Array.from([3, 1, 0, 0, 0]), ...parts, Uint8Array.of(0x3b)]);
    },
  };
}

function lzw(px) {
  const out = [];
  let block = new Uint8Array(256), n = 0, acc = 0, bits = 0, size = 9, next = 258;
  const byte = (b) => { block[++n] = b; if (n === 255) { block[0] = 255; out.push(block); block = new Uint8Array(256); n = 0; } };
  const put = (c) => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  const HS = 1 << 14, keys = new Int32Array(HS).fill(-1), vals = new Int16Array(HS);
  put(256);
  let cur = px[0];
  for (let i = 1; i < px.length; i++) {
    const key = (cur << 8) | px[i];
    let h = (Math.imul(key, 0x9e3779b1) >>> 18) & (HS - 1);
    while (keys[h] !== -1 && keys[h] !== key) h = (h + 1) & (HS - 1);
    if (keys[h] === key) { cur = vals[h]; continue; }
    put(cur);
    if (next < 4096) { keys[h] = key; vals[h] = next++; if (next - 1 === 1 << size && size < 12) size++; }
    else { put(256); keys.fill(-1); size = 9; next = 258; }
    cur = px[i];
  }
  put(cur); 
  // the decoder's table is one behind: the width may step once more before the end code
  if (next === 1 << size && size < 12) size++;
  put(257);
  if (bits) byte(acc & 255);
  if (n) { block[0] = n; out.push(block.slice(0, n + 1)); }
  return joinBytes(out);
}

// ------------------------------------------------------------ what happens when
// Frames of a clip: { value (the dial, or null), explode (0 to 1) }.
// turns: how many times round, for a dial that goes round.
export function storyboard(what, dial, fps, turns = 1) {
  const ease = (t) => t * t * (3 - 2 * t), out = [];
  const still = dial ? dial.value : null;
  if (what === "explode" || what === "both") {
    const hold = Math.round(0.4 * fps), slide = Math.round(1.6 * fps), look = Math.round(0.8 * fps);
    for (let i = 0; i < hold; i++) out.push({ value: still, explode: 0 });
    for (let i = 1; i <= slide; i++) out.push({ value: still, explode: ease(i / slide) });
    for (let i = 0; i < look; i++) out.push({ value: still, explode: 1 });
    for (let i = 1; i <= slide; i++) out.push({ value: still, explode: 1 - ease(i / slide) });
    if (what === "explode") for (let i = 0; i < hold; i++) out.push({ value: still, explode: 0 });
  }
  if ((what === "motion" || what === "both") && dial) {
    const span = (dial.max - dial.min) * (dial.loop ? turns : 1), n = Math.round((dial.loop ? 1 + 3 * turns : 4) * fps);
    // from where it stands and back to there, so the clip loops
    if (dial.loop) for (let i = 0; i < n; i++) out.push({ value: dial.value + (span * i) / n, explode: 0 });
    else {
      const start = Math.acos(1 - 2 * Math.max(0, Math.min(1, (dial.value - dial.min) / span)));
      for (let i = 0; i < n; i++) out.push({ value: dial.min + (span * (1 - Math.cos(start + (2 * Math.PI * i) / n))) / 2, explode: 0 });
    }
  }
  return out;
}

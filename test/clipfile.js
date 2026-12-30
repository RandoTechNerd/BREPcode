// The files a clip is saved as (src/clipfile.js): a GIF is decoded again here
// and compared, an MP4's boxes are walked and its offsets followed.
import { mp4, gifWriter, storyboard } from "../src/clipfile.js";
let pass = 0, fail = 0;
const check = (l, ok, d = "") => { if (ok) pass++; else { fail++; console.log(`FAIL  ${l}${d ? `  — ${d}` : ""}`); } };

// ---- a GIF reader, plain and slow
function readGif(b) {
  let o = 13 + 768; const W = b[6] | (b[7] << 8), H = b[8] | (b[9] << 8), pal = b.subarray(13, 13 + 768), screen = new Uint8Array(W * H), frames = [];
  let clear = -1;
  for (;;) {
    const t = b[o++];
    if (t === 0x3b) return { W, H, pal, frames, end: o === b.length };
    if (t === 0x21) { if (b[o] === 0xf9) clear = b[o + 2] & 1 ? b[o + 5] : -1; o++; while (b[o]) o += b[o] + 1; o++; continue; }
    if (t !== 0x2c) throw new Error("bad block " + t);
    const [x, y, w, h] = [0, 2, 4, 6].map((k) => b[o + k] | (b[o + k + 1] << 8)); o += 9;
    const min = b[o++], data = [];
    while (b[o]) { data.push(...b.subarray(o + 1, o + 1 + b[o])); o += b[o] + 1; } o++;
    const CC = 1 << min, out = []; let size = min + 1, dict = [], prev = null, acc = 0, bits = 0, ended = false;
    const reset = () => { dict = []; for (let i = 0; i < CC + 2; i++) dict.push(i < CC ? [i] : []); size = min + 1; prev = null; };
    reset();
    for (const byte of data) { acc |= byte << bits; bits += 8; while (bits >= size && !ended) { const c = acc & ((1 << size) - 1); acc >>>= size; bits -= size;
      if (c === CC) { reset(); continue; } if (c === CC + 1) { ended = true; break; }
      if (c > dict.length || (c === dict.length && !prev)) throw new Error(`bad code ${c} of ${dict.length}`);
      const e = c < dict.length ? dict[c] : [...prev, prev[0]]; out.push(...e);
      if (prev && dict.length < 4096) dict.push([...prev, e[0]]); if (dict.length === 1 << size && size < 12) size++; prev = e; } }
    if (!ended) throw new Error("no end code");
    if (out.length !== w * h) throw new Error(`${out.length} pixels for ${w} x ${h}`);
    out.forEach((c, i) => { if (c !== clear) screen[(y + ((i / w) | 0)) * W + x + (i % w)] = c; });
    frames.push(Uint8Array.from(screen));
  }
}
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const [name, W, H, paint] of [
  ["flat with a moving square", 60, 40, (x, y, f) => (x > f * 6 && x < f * 6 + 12 && y > 10 && y < 25 ? [220, 60, 40] : [240, 240, 240])],
  ["noise, which fills the code table", 130, 90, () => [rnd() * 255, rnd() * 255, rnd() * 255]],
  ["a gradient", 200, 50, (x, y, f) => [x, y * 4, f * 20]],
  ["nothing moves", 20, 20, () => [10, 20, 30]]]) {
  const frames = [0, 1, 2, 3].map((f) => { const p = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) p.set([...paint(i % W, (i / W) | 0, f), 255], i * 4); return p; });
  const g = gifWriter({ width: W, height: H, delay: 5 });
  g.learn(frames); frames.forEach((f) => g.add(f));
  try {
    const r = readGif(g.done());
    let worst = 0, sum = 0;
    r.frames.forEach((px, f) => px.forEach((c, i) => { for (let k = 0; k < 3; k++) { const e = Math.abs(r.pal[c * 3 + k] - frames[f][i * 4 + k]); worst = Math.max(worst, e); sum += e; } }));
    const mean = sum / (4 * W * H * 3);
    check(`gif: ${name}`, r.end && r.frames.length === 4 && mean < (name.startsWith("noise") ? 25 : 8), `mean ${mean.toFixed(1)} worst ${worst}`);
  } catch (e) { check(`gif: ${name}`, false, e.message); }
}
// every length round the points where the code width grows
let broke = "";
for (let n = 240; n < 1100 && !broke; n++) { const g = gifWriter({ width: n, height: 1, delay: 5 }), p = new Uint8ClampedArray(n * 4).map(() => rnd() * 255); g.add(p); try { readGif(g.done()); } catch (e) { broke = `${n} px: ${e.message}`; } }
check("gif: every length decodes", !broke, broke);

// ---- the MP4's boxes
const chunks = [5, 9, 3].map((n, i) => ({ data: new Uint8Array(n).fill(i + 1), key: i === 0 })), file = mp4({ chunks, width: 640, height: 360, fps: 60, codec: "avc1.640028", description: Uint8Array.of(1, 100, 0, 40) });
const V = new DataView(file.buffer), found = {};
const walk = (a, b) => { while (a < b) { const n = V.getUint32(a), t = String.fromCharCode(...file.subarray(a + 4, a + 8)); if (n < 8 || a + n > b) throw new Error("box " + t); found[t] = [a, n]; if (["moov", "trak", "mdia", "minf", "stbl", "dinf"].includes(t)) walk(a + 8, a + n); a += n; } };
walk(0, file.length);
check("mp4: every box is there and the index is in front", ["ftyp", "mvhd", "tkhd", "mdhd", "hdlr", "vmhd", "stsd", "stts", "stss", "stsc", "stsz", "stco", "mdat"].every((t) => found[t]) && found.moov[0] < found.mdat[0], Object.keys(found).join(" "));
check("mp4: the offset is the first frame", V.getUint32(found.stco[0] + 16) === found.mdat[0] + 8 && file[found.mdat[0] + 8] === 1);
check("mp4: three frames at 60 a second", V.getUint32(found.stts[0] + 16) === 3 && V.getUint32(found.mdhd[0] + 20) === 60 && V.getUint32(found.mdhd[0] + 24) === 3);

// ---- the order of things
const crank = { value: 30, min: 0, max: 360, loop: true }, lid = { value: 0, min: 0, max: 110, loop: false };
const a = storyboard("motion", crank, 60), b = storyboard("motion", lid, 60), c = storyboard("both", lid, 20);
check("a turn starts where it stands and stops one frame short", a[0].value === 30 && a.length === 240 && Math.abs(a.at(-1).value - 388.5) < 1e-6);
check("a lid opens and shuts, and loops", b[0].value === 0 && Math.max(...b.map((f) => f.value)) > 109.9 && b.at(-1).value < 0.1);
check("both: apart, together, then moving", c[0].explode === 0 && Math.max(...c.map((f) => f.explode)) === 1 && c.at(-1).explode === 0 && c.every((f) => f.explode === 0 || f.value === 0));
const four = storyboard("motion", crank, 60, 4);
check("a crank geared four to one goes round four times", four.length === 780 && Math.abs(four.at(-1).value - (30 + 1440 - 1440 / 780)) < 1e-6);
console.log(`clipfile: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

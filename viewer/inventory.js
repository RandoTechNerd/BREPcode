// Model inventory: browse a local folder of STL / OBJ / 3MF files as
// thumbnails and click to import. Everything here stays on the user's
// machine — files are read via the File System Access API (or a
// webkitdirectory input as fallback) and thumbnails render locally.
//
// The parsers below exist ONLY for thumbnails, so they favour speed and
// tolerance over fidelity: raw triangle soup in, Float32Array out. Actual
// imports still go through the kernel's own pipeline.

// ------------------------------------------------------------------ STL

export function parseSTL(buf) {
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;

  // Reliable binary detection: a binary STL is EXACTLY 84 + 50*n bytes, where
  // n is the triangle count at offset 80. The "solid" header trick is
  // unreliable (many binary exporters write "solid <name>" too), so match on
  // the exact byte length first — that's what was blanking some thumbnails.
  const asBinary = () => {
    if (bytes.length < 84) return null;
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = dv.getUint32(80, true);
    if (bytes.length !== 84 + n * 50) return null;   // not a clean binary STL
    const out = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const base = 84 + i * 50 + 12;                 // skip the per-facet normal
      for (let k = 0; k < 9; k++) out[i * 9 + k] = dv.getFloat32(base + k * 4, true);
    }
    return out;
  };
  const asAscii = () => {
    const text = new TextDecoder().decode(bytes);
    if (!/facet\s+normal/i.test(text)) return null;  // no facets → not ascii STL
    const out = [];
    for (const m of text.matchAll(/vertex\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)\s+(-?[\d.eE+]+)/g)) {
      out.push(+m[1], +m[2], +m[3]);
    }
    return out.length ? new Float32Array(out) : null;
  };

  // exact binary match wins; otherwise try ascii; otherwise a lenient binary read
  return asBinary() || asAscii() || (() => {
    if (bytes.length < 84) return new Float32Array(0);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const n = dv.getUint32(80, true);
    const count = Math.min(n, Math.floor((bytes.length - 84) / 50));
    const out = new Float32Array(count * 9);
    for (let i = 0; i < count; i++) {
      const base = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) out[i * 9 + k] = dv.getFloat32(base + k * 4, true);
    }
    return out;
  })();
}

// ------------------------------------------------------------------ OBJ

export function parseOBJ(text) {
  const verts = [];
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t.startsWith("v ")) {
      verts.push(t.slice(2).trim().split(/\s+/).map(Number));
    } else if (t.startsWith("f ")) {
      const idx = t.slice(2).trim().split(/\s+/)
        .map((tok) => parseInt(tok.split("/")[0], 10))
        .map((i) => (i < 0 ? verts.length + i : i - 1));
      for (let k = 1; k + 1 < idx.length; k++) {
        for (const i of [idx[0], idx[k], idx[k + 1]]) {
          const v = verts[i];
          if (v) out.push(v[0], v[1], v[2]);
        }
      }
    }
  }
  return new Float32Array(out);
}

// ------------------------------------------------------------------ 3MF
//
// A 3MF is a zip holding 3D/3dmodel.model (XML). This is a minimal reader:
// central directory scan, stored entries sliced, deflated entries fed to
// DecompressionStream. The XML is mined with regexes — fine for the
// vertex/triangle lists every slicer emits.

async function inflateRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ZIP64. A 32-bit field holding 0xFFFFFFFF (or a 16-bit one holding 0xFFFF) is
// not a value — it is a flag saying "the real number is in the ZIP64 record".
// Taking it literally is how a 219KB file asks to be read at offset 4,294,967,295
// and the whole import dies with "Offset is outside the bounds of the DataView".
//
// It is not only huge archives that need this: plenty of writers emit ZIP64
// unconditionally when they are streaming and do not know the final size yet,
// which is exactly how an ordinary 3MF from a slicer ends up here.
const U32_MAX = 0xffffffff;
const U16_MAX = 0xffff;

// Read the central directory's position and entry count, consulting the ZIP64
// records when the ordinary fields are sentinels.
function centralDirectory(bytes, dv) {
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (i + 4 <= bytes.length && dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip (no central directory)");

  let count = dv.getUint16(eocd + 10, true);
  let offset = dv.getUint32(eocd + 16, true);
  if (count !== U16_MAX && offset !== U32_MAX) return { count, offset };

  // The ZIP64 locator sits immediately before the end record.
  const loc = eocd - 20;
  if (loc < 0 || dv.getUint32(loc, true) !== 0x07064b50) {
    throw new Error("this zip needs ZIP64 but has no ZIP64 locator");
  }
  const z64 = Number(dv.getBigUint64(loc + 8, true));
  if (z64 < 0 || z64 + 56 > bytes.length || dv.getUint32(z64, true) !== 0x06064b50) {
    throw new Error("this zip's ZIP64 record is missing or unreadable");
  }
  if (count === U16_MAX) count = Number(dv.getBigUint64(z64 + 32, true));
  if (offset === U32_MAX) offset = Number(dv.getBigUint64(z64 + 48, true));
  return { count, offset };
}

// An entry's own oversized fields live in extra-field block 0x0001, in a fixed
// order but only for the fields that were sentinels — so the order they are
// consumed in has to match which ones actually overflowed.
function zip64Extra(dv, at, len, need) {
  let p = at;
  const end = at + len;
  while (p + 4 <= end) {
    const id = dv.getUint16(p, true);
    const size = dv.getUint16(p + 2, true);
    if (id === 0x0001) {
      let q = p + 4;
      const got = {};
      if (need.uncomp && q + 8 <= end) { got.uncomp = Number(dv.getBigUint64(q, true)); q += 8; }
      if (need.comp && q + 8 <= end) { got.comp = Number(dv.getBigUint64(q, true)); q += 8; }
      if (need.local && q + 8 <= end) { got.local = Number(dv.getBigUint64(q, true)); q += 8; }
      return got;
    }
    p += 4 + size;
  }
  return {};
}

// Walk the central directory once. Both readers below use this, so ZIP64 is
// handled in one place rather than in two that can drift apart.
function* zipEntries(bytes, dv) {
  const { count, offset } = centralDirectory(bytes, dv);
  let p = offset;
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    let compSize = dv.getUint32(p + 20, true);
    const uncSize = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    let localOff = dv.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    if (compSize === U32_MAX || localOff === U32_MAX || uncSize === U32_MAX) {
      const big = zip64Extra(dv, p + 46 + nameLen, extraLen, {
        uncomp: uncSize === U32_MAX, comp: compSize === U32_MAX, local: localOff === U32_MAX,
      });
      if (big.comp !== undefined) compSize = big.comp;
      if (big.local !== undefined) localOff = big.local;
    }
    p += 46 + nameLen + extraLen + commentLen;
    yield { name, method, compSize, localOff };
  }
}

// Where an entry's bytes actually start: the local header repeats the name and
// extra lengths, and they can differ from the central directory's.
function entryData(bytes, dv, { localOff, compSize }) {
  if (localOff + 30 > bytes.length) throw new Error("zip entry points past the end of the file");
  const lNameLen = dv.getUint16(localOff + 26, true);
  const lExtraLen = dv.getUint16(localOff + 28, true);
  const start = localOff + 30 + lNameLen + lExtraLen;
  return bytes.subarray(start, Math.min(start + compSize, bytes.length));
}

export async function unzipEntry(buf, namePattern) {
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (const e of zipEntries(bytes, dv)) {
    if (!namePattern.test(e.name)) continue;
    const data = entryData(bytes, dv, e);
    if (e.method === 0) return data;
    if (e.method === 8) return await inflateRaw(data);
    throw new Error(`unsupported zip method ${e.method}`);
  }
  throw new Error("entry not found in zip");
}

// Every entry whose name matches, not just the first — a 3MF that uses the
// production extension keeps its geometry in separate part files.
export async function unzipEntries(buf, namePattern) {
  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Map();
  for (const e of zipEntries(bytes, dv)) {
    if (!namePattern.test(e.name)) continue;
    const data = entryData(bytes, dv, e);
    if (e.method === 0) out.set(e.name, data);
    else if (e.method === 8) out.set(e.name, await inflateRaw(data));
  }
  return out;
}

// A 3MF's objects, by id, from one .model part.
//
// An object is EITHER a mesh or a list of components pointing at other objects
// — possibly in a different part file. That second form is the 3MF "production
// extension", and it is what every multi-part Bambu/Orca project uses.
function parseModelPart(xml, onProgress) {
  const objects = new Map();
  // Split on object boundaries rather than regexing across the whole document:
  // a 2.6MB part with 100k vertices makes any backtracking regex miserable.
  const chunks = xml.split(/<object\b/).slice(1);
  for (const chunk of chunks) {
    const id = /^[^>]*\bid="([^"]+)"/.exec(chunk)?.[1];
    if (!id) continue;
    const body = chunk.slice(0, chunk.indexOf("</object>") + 1 || undefined);

    const components = [];
    for (const m of body.matchAll(/<component\b([^>]*)\/?>/g)) {
      const attrs = m[1];
      const objectid = /\bobjectid="([^"]+)"/.exec(attrs)?.[1];
      if (!objectid) continue;
      components.push({
        objectid,
        path: /\bp:path="([^"]+)"/.exec(attrs)?.[1] || null,
        transform: /\btransform="([^"]+)"/.exec(attrs)?.[1] || null,
      });
    }
    if (components.length) { objects.set(id, { components }); continue; }

    const mesh = scanMesh(body, onProgress);
    if (mesh.nVerts) objects.set(id, mesh);
  }
  return objects;
}

// The vertex and triangle lists of one <object>, read by walking the text
// rather than by regex, into flat typed arrays.
//
// It reads exactly what the two regexes it replaces read (x, y, z in that
// order inside one <vertex> tag; v1, v2, v3 in that order inside one
// <triangle> tag, digits only; a paint attribute only after v3), but a
// 2-million-triangle part took 12 s as regex matches pushed into arrays of
// arrays, and takes about 2 s this way.
//   verts: Float64Array, 3 a vertex     tris: Uint32Array, 3 a triangle
//   paint: sparse array of hex strings by triangle, or null
const isWord = (c) => (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
// where the value of attribute `name` starts inside [from, end), or -1 (the
// name has to start a word, as \b did)
function attrAt(s, key, from, end) {
  let i = from;
  for (;;) {
    i = s.indexOf(key, i);
    if (i < 0 || i >= end) return -1;
    if (i > 0 && !isWord(s.charCodeAt(i - 1))) return i + key.length;
    i += key.length;
  }
}
const PAINT_ATTR = /\b(?:paint_color|mmu_segmentation)="([0-9A-Fa-f]+)"/;
function scanMesh(body, onProgress) {
  let verts = new Float64Array(3 * 4096), nv = 0;
  let p = 0;
  const total = body.length || 1;
  let tick = 0;
  for (;;) {
    p = body.indexOf("<vertex", p);
    if (p < 0) break;
    let e = body.indexOf(">", p);
    if (e < 0) e = body.length;
    const xs = attrAt(body, 'x="', p + 7, e);
    const xe = xs < 0 ? -1 : body.indexOf('"', xs);
    const ys = xe < 0 ? -1 : attrAt(body, 'y="', xe + 1, e);
    const ye = ys < 0 ? -1 : body.indexOf('"', ys);
    const zs = ye < 0 ? -1 : attrAt(body, 'z="', ye + 1, e);
    const ze = zs < 0 ? -1 : body.indexOf('"', zs);
    if (ze > zs && ze <= e && xe > xs && ye > ys) {
      if (nv * 3 + 3 > verts.length) { const g = new Float64Array(verts.length * 2); g.set(verts); verts = g; }
      verts[nv * 3] = +body.substring(xs, xe);
      verts[nv * 3 + 1] = +body.substring(ys, ye);
      verts[nv * 3 + 2] = +body.substring(zs, ze);
      nv++;
    }
    p = e;
    if (onProgress && (++tick & 0x3ffff) === 0) onProgress(p / total);
  }

  let tris = new Uint32Array(3 * 4096), nt = 0;
  let paint = null;
  // digits up to the closing quote, as (\d+)" did; -1 when it is anything else
  let numEnd = 0;
  const int = (at, end) => {
    let v = 0, i = at;
    for (; i < end; i++) {
      const c = body.charCodeAt(i);
      if (c === 34) break;
      if (c < 48 || c > 57) return -1;
      v = v * 10 + (c - 48);
    }
    if (i === at || i >= end) return -1;
    numEnd = i;
    return v;
  };
  p = 0;
  for (;;) {
    p = body.indexOf("<triangle", p);
    if (p < 0) break;
    let e = body.indexOf(">", p);
    if (e < 0) e = body.length;
    const s1 = attrAt(body, 'v1="', p + 9, e);
    const a = s1 < 0 ? -1 : int(s1, e);
    const s2 = a < 0 ? -1 : attrAt(body, 'v2="', numEnd + 1, e);
    const b = s2 < 0 ? -1 : int(s2, e);
    const s3 = b < 0 ? -1 : attrAt(body, 'v3="', numEnd + 1, e);
    const c = s3 < 0 ? -1 : int(s3, e);
    if (c >= 0) {
      if (nt * 3 + 3 > tris.length) { const g = new Uint32Array(tris.length * 2); g.set(tris); tris = g; }
      tris[nt * 3] = a; tris[nt * 3 + 1] = b; tris[nt * 3 + 2] = c;
      // what the slicer's paint tool left on a triangle, if anything (nothing
      // for most): Bambu / Orca write paint_color, Prusa slic3rpe:mmu_segmentation
      if (e - numEnd > 14) {
        const pc = PAINT_ATTR.exec(body.substring(numEnd + 1, e))?.[1];
        if (pc) (paint ??= [])[nt] = pc;
      }
      nt++;
    }
    p = e;
    if (onProgress && (++tick & 0x3ffff) === 0) onProgress(p / total);
  }
  return { verts: verts.subarray(0, nv * 3), nVerts: nv, tris: tris.subarray(0, nt * 3), nTris: nt, paint };
}

// A growable Float32Array: collect() used to push 19 million numbers into a
// plain array and copy the lot into a typed one afterwards.
function floatBag(room = 1024) {
  return {
    a: new Float32Array(Math.max(16, room)), n: 0,
    need(k) {
      if (this.n + k <= this.a.length) return;
      const g = new Float32Array(Math.max(this.a.length * 2, this.n + k));
      g.set(this.a.subarray(0, this.n));
      this.a = g;
    },
    done() { return this.a.slice(0, this.n); },
  };
}

// "a|b|c": each step a 3MF transform, applied left to right. Read ONCE into
// numbers (it was re-read from text for every corner of every triangle); a
// step that is not twelve finite numbers moves nothing, as before.
function transformSteps(transform) {
  return String(transform || "").split("|").filter(Boolean).map((t) => {
    const n = t.trim().split(/\s+/).map(Number);
    return n.length < 12 || n.some((v) => !Number.isFinite(v)) ? null : n;
  }).filter(Boolean);
}

// 3MF transform: "m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32", row-major
// with the translation last — so a point goes x*m00 + y*m10 + z*m20 + m30.
function applyTransform(p, t) {
  if (!t) return p;
  const n = t.trim().split(/\s+/).map(Number);
  if (n.length < 12 || n.some((v) => !Number.isFinite(v))) return p;
  const [x, y, z] = p;
  return [
    x * n[0] + y * n[3] + z * n[6] + n[9],
    x * n[1] + y * n[4] + z * n[7] + n[10],
    x * n[2] + y * n[5] + z * n[8] + n[11],
  ];
}

// A slicer's per-triangle paint (Bambu / Orca "paint_color", Prusa
// "slic3r:mmu_segmentation"), decoded.
//
// The attribute is a triangle's own little tree, written as hex and read from
// the LAST character to the first, four bits a character, low bit first. A
// node is four bits: the low two say how many of the triangle's sides are
// split (0 = a leaf). For a leaf the high two are its state: 0 unpainted, 1 or
// 2 that extruder, and 3 means "more": the next four bits plus 3 (fifteen
// there means more again). For a split node the high two name the special
// side, and its children follow, LAST child first.
//
// paintLeaves(a, b, c, hex, out) calls out(state, p, q, r) for every piece of
// triangle a-b-c; a piece with state 0 is unpainted. Checked against a real
// Bambu project: all 35,442 painted triangles read to the last character, and
// the picture they draw is the one the slicer saved in the file.

const NIB = new Int8Array(128).fill(-1);
for (let i = 0; i < 16; i++) { NIB["0123456789ABCDEF".charCodeAt(i)] = i; NIB["0123456789abcdef".charCodeAt(i)] = i; }

const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];

// out(state, a, b, c) for every leaf. Returns false when the string is not a
// tree this reader understands (the caller then leaves the triangle unpainted).
export function paintLeaves(a, b, c, hex, out) {
  let at = hex.length - 1;
  let bad = false;
  const nibble = () => {
    if (at < 0) { bad = true; return 0; }
    const n = NIB[hex.charCodeAt(at--) & 127];
    if (n < 0) { bad = true; return 0; }
    return n;
  };
  const walk = (v0, v1, v2, depth) => {
    if (bad || depth > 24) { bad = true; return; }
    const n = nibble();
    const sides = n & 3, hi = n >> 2;
    if (!sides) {
      let state = hi;
      if (hi === 3) {
        let more = nibble();
        state = 3 + more;
        while (more === 15 && !bad) { more = nibble(); state += more; }
      }
      out(state, v0, v1, v2);
      return;
    }
    // the special side first
    let p = [v0, v1, v2];
    for (let j = 0; j < hi; j++) p = [p[1], p[2], p[0]];
    let kids;
    if (sides === 1) {
      const m = mid(p[1], p[2]);
      kids = [[p[0], p[1], m], [m, p[2], p[0]]];
    } else if (sides === 2) {
      const m01 = mid(p[0], p[1]), m02 = mid(p[0], p[2]);
      kids = [[p[0], m01, m02], [m01, p[1], m02], [p[1], p[2], m02]];
    } else {
      const m01 = mid(p[0], p[1]), m12 = mid(p[1], p[2]), m20 = mid(p[2], p[0]);
      kids = [[p[0], m01, m20], [m01, p[1], m12], [m12, p[2], m20], [m01, m12, m20]];
    }
    for (let k = kids.length - 1; k >= 0; k--) walk(kids[k][0], kids[k][1], kids[k][2], depth + 1);
  };
  walk(a, b, c, 0);
  // every character has to be used: a tree that ends early or late was misread
  return !bad && at === -1;
}

// Read a 3MF as the SEPARATE SOLIDS it describes.
//
// This used to read the FIRST .model part in the zip and regex it for
// <vertex>/<triangle>. On any file written by Bambu or Orca that part is
// 3D/3dmodel.model, which holds nothing but <components> pointing into
// 3D/Objects/*.model — so a real 4-colour Benchy read as ZERO triangles.
//
// Flattening everything into one soup was the second mistake. A multi-part
// project is several closed solids that touch and interpenetrate; merged into a
// single mesh the kernel is asked to manifoldize all of them at once, and a
// 33k-triangle Benchy simply hung. Kept apart, each one is a clean closed solid
// the kernel handles on its own — and the user gets parts they can move and
// edit individually, which is what the file meant in the first place.
//
// Returns [{ name, positions }] in build order.
// onProgress(stage, fraction), optional: "unzipping" (no fraction), "reading"
// (0..1 through the model text), "placing" (parts done so far). A caller in a
// worker passes it on to the page; nothing here waits on it.
export async function parse3MFObjects(buf, { onProgress } = {}) {
  onProgress?.("unzipping");
  const parts = await unzipEntries(buf, /\.model$/i);
  if (!parts.size) throw new Error("no model data in that 3MF");

  const dec = new TextDecoder();
  const byPath = new Map();                       // "/3D/x.model" -> Map(id -> object)
  const norm = (p) => "/" + String(p || "").replace(/^\/+/, "");
  let allBytes = 0, doneBytes = 0;
  for (const bytes of parts.values()) allBytes += bytes.length;
  for (const [name, bytes] of parts) {
    const share = bytes.length / (allBytes || 1), base = doneBytes / (allBytes || 1);
    byPath.set(norm(name), parseModelPart(dec.decode(bytes), onProgress && ((f) => onProgress("reading", base + f * share))));
    doneBytes += bytes.length;
  }

  const rootPath = [...byPath.keys()].find((k) => /3dmodel\.model$/i.test(k)) || [...byPath.keys()][0];
  const rootXml = dec.decode(parts.get(rootPath.slice(1)) ?? [...parts.values()][0]);
  parts.clear();                                  // the text is read; the bytes are 100 MB+ on a dense file

  // Collect the triangles of ONE mesh object, with every transform on the way
  // down applied. Components can nest and, in a broken file, cycle.
  const collect = (path, id, transform, depth, into, seen) => {
    const key = `${path}#${id}#${transform}`;
    if (depth > 12 || seen.has(key)) return;
    seen.add(key);
    const obj = byPath.get(path)?.get(id);
    if (!obj) return;
    if (obj.components) {
      for (const c of obj.components) {
        collect(c.path ? norm(c.path) : path, c.objectid,
          transform && c.transform ? `${c.transform}|${transform}` : (c.transform || transform),
          depth + 1, into, seen);
      }
      return;
    }
    // every vertex placed once, with the same sums in the same order as
    // applyTransform (so the numbers are the ones it gave)
    const steps = transformSteps(transform);
    const nV = obj.nVerts;
    let V = obj.verts;
    if (steps.length) {
      V = new Float64Array(nV * 3);
      for (let i = 0; i < nV * 3; i += 3) {
        let x = obj.verts[i], y = obj.verts[i + 1], z = obj.verts[i + 2];
        for (const n of steps) {
          const nx = x * n[0] + y * n[3] + z * n[6] + n[9];
          const ny = x * n[1] + y * n[4] + z * n[7] + n[10];
          const nz = x * n[2] + y * n[5] + z * n[8] + n[11];
          x = nx; y = ny; z = nz;
        }
        V[i] = x; V[i + 1] = y; V[i + 2] = z;
      }
    }
    const T = obj.tris, nT = obj.nTris, paint = obj.paint;
    const bag = into.bag;
    bag.need(nT * 9);
    let P = into.paint;
    const emit = (state, p, q, r) => {
      if (!state) return;
      P.pos.need(9);
      const a = P.pos.a, n = P.pos.n;
      a[n] = p[0]; a[n + 1] = p[1]; a[n + 2] = p[2];
      a[n + 3] = q[0]; a[n + 4] = q[1]; a[n + 5] = q[2];
      a[n + 6] = r[0]; a[n + 7] = r[1]; a[n + 8] = r[2];
      P.pos.n = n + 9;
      P.states.push(state);
    };
    for (let ti = 0; ti < nT; ti++) {
      const i0 = T[ti * 3], i1 = T[ti * 3 + 1], i2 = T[ti * 3 + 2];
      const A = bag.a;
      let n = bag.n;
      if (i0 < nV) { A[n++] = V[i0 * 3]; A[n++] = V[i0 * 3 + 1]; A[n++] = V[i0 * 3 + 2]; }
      if (i1 < nV) { A[n++] = V[i1 * 3]; A[n++] = V[i1 * 3 + 1]; A[n++] = V[i1 * 3 + 2]; }
      if (i2 < nV) { A[n++] = V[i2 * 3]; A[n++] = V[i2 * 3 + 1]; A[n++] = V[i2 * 3 + 2]; }
      bag.n = n;
      // the painted pieces of this triangle, where it will sit in the model
      const pc = paint && paint[ti];
      if (!pc) continue;
      if (i0 >= nV || i1 >= nV || i2 >= nV) continue;
      P ??= (into.paint = { pos: floatBag(4096), states: [] });
      if (pc.length === 1) {
        // one character is a whole triangle in one state: by far the common
        // case (a model painted by region), so it skips the tree walk
        const nib = NIB[pc.charCodeAt(0) & 127];
        if (nib === 4 || nib === 8) {
          P.pos.need(9);
          const a = P.pos.a, m = P.pos.n;
          a[m] = V[i0 * 3]; a[m + 1] = V[i0 * 3 + 1]; a[m + 2] = V[i0 * 3 + 2];
          a[m + 3] = V[i1 * 3]; a[m + 4] = V[i1 * 3 + 1]; a[m + 5] = V[i1 * 3 + 2];
          a[m + 6] = V[i2 * 3]; a[m + 7] = V[i2 * 3 + 1]; a[m + 8] = V[i2 * 3 + 2];
          P.pos.n = m + 9;
          P.states.push(nib >> 2);
          continue;
        }
        if (nib === 0) continue;                    // a whole triangle, unpainted
      }
      const mark = P.pos.n, markS = P.states.length;
      const good = paintLeaves([V[i0 * 3], V[i0 * 3 + 1], V[i0 * 3 + 2]], [V[i1 * 3], V[i1 * 3 + 1], V[i1 * 3 + 2]],
        [V[i2 * 3], V[i2 * 3 + 1], V[i2 * 3 + 2]], pc, emit);
      if (!good) { P.pos.n = mark; P.states.length = markS; }   // misread: leave it unpainted
    }
  };

  // what is loaded in each extruder: paint says "extruder 4", this says what colour that is
  let filaments = [];
  try {
    const proj = new TextDecoder().decode(await unzipEntry(buf, /project_settings\.config$/i));
    filaments = (/"filament_colour"\s*:\s*\[([^\]]*)\]/.exec(proj)?.[1] || "")
      .split(",").map((t) => t.trim().replace(/^"|"$/g, "")).filter((t) => /^#[0-9a-f]{6}/i.test(t)).map((t) => t.slice(0, 7));
  } catch { /* not a slicer project: paint, if any, is drawn in a stand-in colour */ }

  // One entry per PART. An assembly's components are the parts — that is the
  // granularity a slicer shows and the one worth editing.
  const out = [];
  const push = (path, id, transform, label, compXf = null, itemXf = null) => {
    const acc = { bag: floatBag(), paint: null };
    collect(path, id, transform, 0, acc, new Set());
    // srcPath/srcId identify the object this part came from, so the colour
    // fallback can look up its pid/pindex without re-deriving the traversal
    if (acc.bag.n) {
      // compXf / itemXf: the part's own transform and its object's place on the plate, as the file
      // wrote them (kept so an export can hand the project back with this part untouched)
      const o = { name: label, positions: acc.bag.done(), srcPath: path, srcId: id, compXf, itemXf };
      // paint: the painted pieces as their own triangles, each with the
      // extruder it was painted for and that extruder's colour
      if (acc.paint?.states.length) {
        o.paint = { positions: acc.paint.pos.done(), states: Uint16Array.from(acc.paint.states),
          colors: filaments };
      }
      out.push(o);
      onProgress?.("placing", out.length);
    }
  };

  const items = [...rootXml.matchAll(/<item\b([^>]*)>/g)]
    .map((m) => ({
      objectid: /\bobjectid="([^"]+)"/.exec(m[1])?.[1],
      transform: /\btransform="([^"]+)"/.exec(m[1])?.[1] || null,
    }))
    .filter((i) => i.objectid);

  if (items.length) {
    for (const it of items) {
      const obj = byPath.get(rootPath)?.get(it.objectid);
      if (obj?.components) {
        obj.components.forEach((c, i) => {
          push(c.path ? norm(c.path) : rootPath, c.objectid,
            it.transform && c.transform ? `${c.transform}|${it.transform}` : (c.transform || it.transform),
            `part ${out.length + 1}`, c.transform || null, it.transform || null);
        });
      } else {
        push(rootPath, it.objectid, it.transform, `part ${out.length + 1}`);
      }
    }
  } else {
    // No build section: every mesh we found, wherever it lives.
    for (const [path, objs] of byPath) {
      for (const [id, o] of objs) if (o.nVerts) push(path, id, null, `part ${out.length + 1}`);
    }
  }
  // What the slicer called each part, and which are holes. A Bambu / Orca
  // project lists its parts in the same order as the components above:
  // the name typed in the slicer (for a text part, the text itself), and
  // subtype "negative_part" for a part that is cut OUT of the object.
  try {
    const cfg = new TextDecoder().decode(await unzipEntry(buf, /model_settings\.config$/i));
    const parts = [...cfg.matchAll(/<part\b([^>]*)>([\s\S]*?)<\/part>/g)].map((m) => ({
      negative: /subtype="negative_part"/.test(m[1]),
      name: /key="name"\s+value="([^"]*)"/.exec(m[2])?.[1] || "",
      text: /<text_info\b[^>]*\btext="([^"]*)"/.exec(m[2])?.[1] || "",
    }));
    const plain = (t) => t.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
    if (parts.length === out.length) {
      out.forEach((o, i) => {
        const label = plain(parts[i].text) || plain(parts[i].name).replace(/\.(stl|3mf|obj|step|stp)$/i, "");
        if (label) o.name = label;
        if (parts[i].text) o.text = plain(parts[i].text);
        if (parts[i].negative) o.negative = true;
      });
    }
  } catch { /* not a slicer project: "part N" it is */ }
  return out;
}

// What colour is each part?
//
// A slicer project says this in two places, and needs both: which EXTRUDER a
// part prints on (Metadata/model_settings.config) and what colour is loaded in
// each extruder (filament_colour in Metadata/project_settings.config). Neither
// is standard 3MF — they are Bambu/Orca's own — but between them they are the
// only record of what the model is supposed to look like, and without them a
// 4-colour Benchy imports as eight identical grey slices.
//
// Returns hex strings positioned to match parse3MFObjects(), with null where a
// part has no colour to report.
// One clear colour per extruder, for files that name extruders but not their filaments.
const DEFAULT_EXTRUDER_COLOURS = ["#F2F2F2", "#D62828", "#2A9D4B", "#2F6FDB", "#F4C430", "#8E44AD", "#F28C28",
  "#1FB5B0", "#E75480", "#5C3A1E", "#222222", "#9CCB3B", "#7FA7E8", "#B8B8B8", "#C0392B", "#16A085"];
// `objects`, optional: what parse3MFObjects() already returned for this file,
// so the fallback below does not read a dense file a second time just to
// learn which object each part came from.
export async function parse3MFPartColours(buf, { objects: known } = {}) {
  let cfg = "", proj = "";
  try { cfg = new TextDecoder().decode(await unzipEntry(buf, /model_settings\.config$/i)); } catch { cfg = ""; }
  try { proj = new TextDecoder().decode(await unzipEntry(buf, /project_settings\.config$/i)); } catch { /* colours unknown */ }

  let filaments = (/"filament_colour"\s*:\s*\[([^\]]*)\]/.exec(proj)?.[1] || "")
    .split(",").map((t) => t.trim().replace(/^"|"$/g, "")).filter((t) => /^#[0-9a-f]{6}$/i.test(t));
  // Parts on numbered extruders but no filament list (a part splitter's
  // output, a project saved without its settings): the slicer shows each
  // extruder in its own default colour, so this does too, rather than one grey.
  // That palette is a guess, so a file's own m:colorgroup (below) wins over it.
  const guessed = !filaments.length && /key="extruder"\s+value="\d+"/.test(cfg);
  if (guessed) filaments = Array.from({ length: 64 }, (_, i) => DEFAULT_EXTRUDER_COLOURS[i % DEFAULT_EXTRUDER_COLOURS.length]);

  // Parts appear in the same order as the components they describe.
  const out = [];
  if (cfg && filaments.length) {
    // a part with no extruder of its own prints on its object's
    for (const om of cfg.matchAll(/<object\b[\s\S]*?<\/object>/g)) {
      const head = om[0].split(/<part\b/)[0];
      const objEx = +(/key="extruder"\s+value="(\d+)"/.exec(head)?.[1] || 0);
      for (const m of om[0].matchAll(/<part\b[\s\S]*?<\/part>/g)) {
        const ex = +(/key="extruder"\s+value="(\d+)"/.exec(m[0])?.[1] || 0) || objEx;
        out.push(ex > 0 && filaments[ex - 1] && !/subtype="negative_part"/.test(m[0]) ? filaments[ex - 1].toUpperCase() : null);
      }
    }
  }
  if (out.some(Boolean) && !guessed) return out;

  // FALLBACK: the 3MF materials extension itself. Each object may carry
  // pid/pindex into an <m:colorgroup> palette — the spec-correct mechanism
  // (and what our own colored3MF always wrote). Aligned by srcPath/srcId,
  // never by guesswork about ordering.
  try {
    const objects = known || await parse3MFObjects(buf);
    const parts = await unzipEntries(buf, /\.model$/i);
    const dec = new TextDecoder();
    const palettes = new Map();   // "path" -> Map(groupId -> [hex...])
    const objMeta = new Map();    // "path#id" -> { pid, pindex }
    const norm = (p) => "/" + String(p || "").replace(/^\/+/, "");
    for (const [name, bytes] of parts) {
      const xml = dec.decode(bytes);
      const pal = new Map();
      for (const g of xml.matchAll(/<m:colorgroup\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/m:colorgroup>/g)) {
        pal.set(g[1], [...g[2].matchAll(/<m:color\b[^>]*\bcolor="(#[0-9a-fA-F]{6})/g)].map((c) => c[1].toUpperCase()));
      }
      // <basematerials> (the core spec's own colours): each <base> has a displaycolor
      for (const g of xml.matchAll(/<(?:\w+:)?basematerials\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/(?:\w+:)?basematerials>/g)) {
        pal.set(g[1], [...g[2].matchAll(/<(?:\w+:)?base\b[^>]*\bdisplaycolor="(#[0-9a-fA-F]{6})/g)].map((c) => c[1].toUpperCase()));
      }
      // a colorgroup written without the m: prefix
      for (const g of xml.matchAll(/<colorgroup\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/colorgroup>/g)) {
        pal.set(g[1], [...g[2].matchAll(/<color\b[^>]*\bcolor="(#[0-9a-fA-F]{6})/g)].map((c) => c[1].toUpperCase()));
      }
      palettes.set(norm(name), pal);
      for (const o of xml.matchAll(/<object\b([^>]*)>/g)) {
        const id = /\bid="([^"]+)"/.exec(o[1])?.[1];
        const pid = /\bpid="([^"]+)"/.exec(o[1])?.[1];
        const pindex = /\bpindex="(\d+)"/.exec(o[1])?.[1];
        if (id && pid) objMeta.set(`${norm(name)}#${id}`, { pid, pindex: +(pindex || 0) });
      }
    }
    const own = objects.map((o) => {
      const meta = objMeta.get(`${o.srcPath}#${o.srcId}`);
      if (!meta) return null;
      return palettes.get(o.srcPath)?.get(meta.pid)?.[meta.pindex] ?? null;
    });
    return own.some(Boolean) || !out.some(Boolean) ? own : out;
  } catch {
    return out;
  }
}

// The same file as ONE triangle soup — what a thumbnail wants.
export async function parse3MF(buf) {
  const objects = await parse3MFObjects(buf);
  let n = 0;
  for (const o of objects) n += o.positions.length;
  const all = new Float32Array(n);
  let at = 0;
  for (const o of objects) { all.set(o.positions, at); at += o.positions.length; }
  return all;
}

// The same file as COLOURED groups — what a thumbnail of a multicolour print
// wants. Positions per part with that part's filament colour (null = uncoloured).
// Falls back to [] when the file carries no colour information at all, so the
// caller can keep the cheap single-soup path.
export async function parse3MFColourGroups(buf) {
  const [objects, colours] = await Promise.all([parse3MFObjects(buf), parse3MFPartColours(buf)]);
  if (!colours.some(Boolean)) return [];
  return objects.map((o, i) => ({ positions: o.positions, color: colours[i] || null }));
}

// Route by extension. Returns Float32Array positions (triangle soup).
export async function parseModelFile(name, buf) {
  const ext = name.toLowerCase().split(".").pop();
  if (ext === "stl") return parseSTL(buf);
  if (ext === "obj") return parseOBJ(new TextDecoder().decode(buf));
  if (ext === "3mf") return parse3MF(buf);
  throw new Error(`unsupported file type .${ext}`);
}

// ----------------------------------------------------------- thumbnails
//
// One small hidden renderer shared by every tile. preserveDrawingBuffer so
// toDataURL right after render() is reliable.

export function makeThumbnailer(THREE, size = 176) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: true, preserveDrawingBuffer: true,
  });
  renderer.setSize(size, size);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.65));
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(60, -80, 120);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10000);
  camera.up.set(0, 0, 1);
  const material = new THREE.MeshStandardMaterial({
    color: 0x9fb4d6, metalness: 0.1, roughness: 0.55,
  });

  return {
    // `groups` (optional): [{ positions, color }] — a multicolour 3MF renders
    // one mesh per part in its filament colour, so the tile looks like the
    // print. Without it, the whole soup renders in the house grey.
    snapshot(positions, groups = null) {
      const parts = groups?.length
        ? groups.filter((gr) => gr.positions?.length)
        : (positions?.length ? [{ positions, color: null }] : []);
      if (!parts.length) return null;
      const meshes = [], extraMats = [];
      const bounds = new THREE.Box3();
      for (const part of parts) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
        g.computeVertexNormals();
        g.computeBoundingBox();
        const bb = g.boundingBox;
        if (!bb || !Number.isFinite(bb.min.x) || !Number.isFinite(bb.max.x)) { g.dispose(); continue; }
        let m = material;
        if (part.color) {
          m = material.clone();
          m.color.set(part.color);
          extraMats.push(m);
        }
        const mesh = new THREE.Mesh(g, m);
        meshes.push(mesh);
        scene.add(mesh);
        bounds.union(bb);
      }
      // guard against NaN/degenerate geometry — that's what rendered blank
      if (!meshes.length || bounds.isEmpty()) {
        for (const mesh of meshes) { scene.remove(mesh); mesh.geometry.dispose(); }
        for (const m of extraMats) m.dispose();
        return null;
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const radius = bounds.getSize(new THREE.Vector3()).length() / 2;
      if (!Number.isFinite(radius) || radius <= 0
          || !Number.isFinite(center.x) || !Number.isFinite(center.y) || !Number.isFinite(center.z)) {
        for (const mesh of meshes) { scene.remove(mesh); mesh.geometry.dispose(); }
        for (const m of extraMats) m.dispose();
        return null;
      }
      const r = Math.max(radius, 0.001);
      const dir = new THREE.Vector3(1, -1, 0.75).normalize();
      camera.position.copy(center).addScaledVector(dir, r * 3.1);
      camera.near = r / 100;
      camera.far = r * 100;
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL("image/png");
      for (const mesh of meshes) { scene.remove(mesh); mesh.geometry.dispose(); }
      for (const m of extraMats) m.dispose();
      return url;
    },
    dispose() {
      material.dispose();
      renderer.dispose();
    },
  };
}

// ------------------------------------------------------------ persistence
//
// IndexedDB keeps (a) the folder handle so the pick survives reloads and
// (b) generated thumbnails keyed by name|size|mtime, so a folder only pays
// the snapshot cost once.

const DB = "brepcode-inventory";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore("kv");
      req.result.createObjectStore("thumbs");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet(store, key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(store).objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbSet(store, key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// v3: colour-aware 3MF thumbnails — the bump regenerates the all-grey tiles.
// (v2 bypassed blanks cached by the old unreliable binary/ASCII detection.)
export const thumbKey = (f) => `v3|${f.name}|${f.size}|${f.lastModified}`;

// --------------------------------------------------------------- scanning

const MODEL_RE = /\.(stl|obj|3mf)$/i;

// Recursive directory walk (File System Access API), depth-capped so a
// pick of ~/Documents doesn't spiral. Returns [{name, path, getFile}].
export async function scanDirectory(dirHandle, maxDepth = 2, cap = 400) {
  const out = [];
  async function walk(handle, path, depth) {
    for await (const entry of handle.values()) {
      if (out.length >= cap) return;
      if (entry.kind === "file" && MODEL_RE.test(entry.name)) {
        out.push({ name: entry.name, path: path + entry.name, handle: entry });
      } else if (entry.kind === "directory" && depth < maxDepth) {
        await walk(entry, `${path}${entry.name}/`, depth + 1);
      }
    }
  }
  await walk(dirHandle, "", 0);
  out.sort((a, b) => a.path.localeCompare(b.path));
  return out;
}

// Fallback for browsers without showDirectoryPicker: a FileList from an
// <input webkitdirectory> mapped to the same shape.
export function scanFileList(files) {
  return [...files]
    .filter((f) => MODEL_RE.test(f.name))
    .map((f) => ({
      name: f.name,
      path: f.webkitRelativePath || f.name,
      handle: { getFile: async () => f },
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

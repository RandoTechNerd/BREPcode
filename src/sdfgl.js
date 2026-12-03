// Instant preview: a shape tree as a little program for the GPU.
//
// The exact kernel is the truth, but even a quick build is a round trip
// through a worker, and a slider dragged across its range asks for dozens of
// them. This turns the same shape tree the kernel gets into a signed distance
// function the GPU ray-marches every frame, so the model follows the slider
// live and the exact build replaces it when the slider is let go.
//
// The tree is NOT turned into GLSL. Generated shaders have to be compiled,
// and on Windows (ANGLE -> HLSL) a ray-marcher with the tree inlined into it
// took from 0.2 s to many seconds per new structure: every egg count of an egg
// tray, every notch count of a knob, a fresh stall. Instead one fixed shader
// (SDF_VM below) interprets a postfix program read out of a float texture:
// compiled once per session, and from then on any model, any structure, is
// one texture upload.
//
// What it is NOT: exact. Fillets and chamfers show sharp, a hull is the
// polytope of sampled points, a low-$fn cylinder shows round. Shapes with no
// honest distance field (imports, textures, sweeps along paths) make the whole
// tree unsupported and the page keeps its old behaviour.
//
//   const r = shapeToSdf(shape);
//   r.ok      -> { data: Float32Array, count, bounds: [lo, hi], nodes }
//   !r.ok     -> { ok: false, reason }
//
// data = [count instructions x 4 floats][numbers]. An instruction's offsets
// point into the numbers, counted from where they start (4 * count).

import { Matrix4, Vector3 } from "three";
import { ConvexHull } from "three/addons/math/ConvexHull.js";

const ID = new Matrix4();
const isIdentity = (m) => m.elements.every((v, i) => Math.abs(v - ID.elements[i]) < 1e-12);

// opcodes (keep in step with SDF_VM)
const OP = { LEAF: 1, UNION: 2, SUB: 3, INTER: 4, TEST: 5 };
const LEAF = { BOX: 1, CYL: 2, CONE: 3, SPHERE: 4, TORUS: 5, PRISM: 6, REVOLVE: 7, PLANES: 8 };
export const SDF_STACK = 24;

class Unsupported extends Error {}

// ------------------------------------------------------------ the compiler

export function shapeToSdf(shape, opts = {}) {
  const maxNodes = opts.maxNodes ?? 4000;
  const nums = [];
  let count = 0;
  const push = (...v) => { const at = nums.length; for (const x of v) nums.push(+x || 0); return at; };

  // Each visit returns { code: [[op,a,b,c], ...], lo, hi }: postfix code and world box.
  const visit = (n, M) => {
    if (!n || typeof n !== "object") throw new Unsupported("empty shape");
    if (++count > maxNodes) throw new Unsupported(`more than ${maxNodes} pieces`);
    switch (n.kind) {
      case "xform": return visit(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
      case "group": return combine("UNION", n.children, M);
      case "op": return combine(n.operation, n.children, M);
      case "edgeop": return visit(n.child, M);          // fillet / chamfer: shown sharp
      case "prim": return leaf(...prim(n), M);
      case "prism": return leaf(LEAF.PRISM, prismData(n), prismBox(n), M);
      case "revolve": return leaf(LEAF.REVOLVE, revolveData(n), revolveBox(n), M);
      case "hull": return hullNode(n, M);
      default: throw new Unsupported(n.kind || "unknown shape");
    }
  };

  // A leaf reads the point through its inverse placement (or -1: none), and
  // its local distance is scaled back to world mm by the placement's stretch.
  const leaf = (type, at, [lo, hi], M) => {
    let xf = -1;
    if (!isIdentity(M)) {
      const inv = new Matrix4().copy(M).invert();
      const e = inv.elements;           // column-major
      xf = push(e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14], stretch(inv));
    }
    return { code: [[OP.LEAF, type, at, xf]], ...transformBox(lo, hi, M) };
  };

  const combine = (operation, children, M) => {
    const kids = children.filter(Boolean).map((c) => visit(c, M));
    if (!kids.length) throw new Unsupported("empty boolean");
    if (kids.length === 1) return kids[0];
    const [head, ...rest] = kids;
    const code = [...head.code];
    const lo = head.lo.slice(), hi = head.hi.slice();
    const op = { UNION: OP.UNION, SUBTRACT: OP.SUB, INTERSECT: OP.INTER }[operation];
    if (!op) throw new Unsupported(`boolean ${operation}`);
    for (const k of rest) {
      // a child's box is a lower bound on its distance: when it says the child
      // cannot change the answer, skip its code and the combine (patterns of holes)
      if (op !== OP.INTER) code.push([OP.TEST, push(...k.lo, ...k.hi), op === OP.UNION ? 0 : 1, k.code.length + 1]);
      code.push(...k.code, [op, 0, 0, 0]);
      for (let i = 0; i < 3; i++) {
        if (op === OP.UNION) { lo[i] = Math.min(lo[i], k.lo[i]); hi[i] = Math.max(hi[i], k.hi[i]); }
        if (op === OP.INTER) { lo[i] = Math.max(lo[i], k.lo[i]); hi[i] = Math.min(hi[i], k.hi[i]); }
      }
    }
    return { code, lo, hi };
  };

  // ---------------------------------------------------------- primitives
  const prim = (n) => {
    const q = n.params || {};
    switch (n.code) {
      case "P.CU": return [LEAF.BOX, push(q.sizeX, q.sizeY, q.sizeZ), [[0, 0, 0], [q.sizeX, q.sizeY, q.sizeZ]]];
      case "P.CY": return [LEAF.CYL, push(q.radius, q.height), [[-q.radius, -q.radius, 0], [q.radius, q.radius, q.height]]];
      case "P.CO": {
        const r = Math.max(q.radiusBottom, q.radiusTop);
        return [LEAF.CONE, push(q.radiusBottom, q.radiusTop, q.height), [[-r, -r, 0], [r, r, q.height]]];
      }
      case "P.S": return [LEAF.SPHERE, push(q.radius), [[-q.radius, -q.radius, -q.radius], [q.radius, q.radius, q.radius]]];
      case "P.T": {
        if (q.arc != null && +q.arc < 360) throw new Unsupported("partial torus");
        const r = q.majorRadius + q.tubeRadius;
        return [LEAF.TORUS, push(q.majorRadius, q.tubeRadius), [[-r, -r, -q.tubeRadius], [r, r, q.tubeRadius]]];
      }
      default: throw new Unsupported(`feature ${n.code}`);
    }
  };

  // A region: [loops, (n, at, x0, y0, x1, y1) per loop]; the first loop is the
  // outline, the rest are holes; each loop's points are x0, y0, x1, y1, ... and
  // its box lets the GPU skip it from afar. Sampled curves arrive with hundreds
  // of points and every pixel walks every point on every step, so each loop is
  // thinned first to the fewest points that stay within a hair of it.
  const region = (n) => {
    const loops = [n.pts, ...(n.holes || []).map((h) => h.pts)].map((l) => (Array.isArray(l) ? thinLoop(l) : l));
    for (const l of loops) if (!Array.isArray(l) || l.length < 3) throw new Unsupported("outline");
    const ats = loops.map((l) => push(...l.flat()));
    return [loops.length, ...loops.flatMap((l, i) => [l.length, ats[i], ...bbox2(l)])];
  };
  const prismData = (n) => { const r = region(n); return push(n.h, ...r); };
  const prismBox = (n) => { const b = bbox2(n.pts); return [[b[0], b[1], 0], [b[2], b[3], n.h]]; };

  // revolve: the profile's x is the radius, its y the height, about world Z;
  // part of a turn is cut by a wedge from +X, counter-clockwise
  const revolveData = (n) => {
    // axisSpan (a profile clear of the axis, a ring) needs nothing: the field spins it as drawn
    const ang = Math.min(360, n.angle ?? 360);
    const a = (ang * Math.PI) / 180;
    const mode = ang >= 360 ? 0 : ang <= 180 ? 1 : 2;
    const r = region(n);
    return push(mode, -Math.sin(a), Math.cos(a), ...r);   // outside the end ray: dot(p, (-sin a, cos a)) > 0
  };
  const revolveBox = (n) => {
    const b = bbox2(n.pts);
    const r = Math.max(Math.abs(b[0]), Math.abs(b[2]));
    return [[-r, -r, b[1]], [r, r, b[3]]];
  };

  // hull: the convex hull of the children's sample points, as planes
  const hullNode = (n, M) => {
    const pts = [];
    for (const c of n.children) samplePoints(c, M, pts);
    if (pts.length < 4) throw new Unsupported("flat hull");
    const hull = new ConvexHull().setFromPoints(pts);
    const planes = [];
    for (const f of hull.faces) {
      const nn = f.normal, c = -f.constant;    // three's face: n.x - constant = 0 (n outward); stored as n.x + c
      if (!planes.some((p) => Math.abs(p[0] - nn.x) < 1e-6 && Math.abs(p[1] - nn.y) < 1e-6 && Math.abs(p[2] - nn.z) < 1e-6 && Math.abs(p[3] - c) < 1e-6)) {
        planes.push([nn.x, nn.y, nn.z, c]);
      }
    }
    if (!planes.length) throw new Unsupported("flat hull");
    const at = push(planes.length, ...planes.flat());
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.getComponent(i)); hi[i] = Math.max(hi[i], p.getComponent(i)); }
    return { code: [[OP.LEAF, LEAF.PLANES, at, -1]], lo, hi };
  };

  try {
    const root = visit(shape, new Matrix4());
    // the stack the program needs (each LEAF pushes, each combine pops one)
    let sp = 0, deep = 0;
    for (const [op] of root.code) { if (op === OP.LEAF) deep = Math.max(deep, ++sp); else if (op !== OP.TEST) sp--; }
    if (deep > SDF_STACK) return { ok: false, reason: `nested ${deep} deep` };
    const pad = 0.02 * Math.max(...root.hi.map((h, i) => h - root.lo[i]), 1) + 0.5;
    const bounds = [root.lo.map((v) => v - pad), root.hi.map((v) => v + pad)];
    if (!bounds.flat().every(Number.isFinite)) return { ok: false, reason: "no size" };
    const data = new Float32Array(root.code.length * 4 + nums.length);
    root.code.forEach((ins, i) => data.set(ins, i * 4));
    data.set(nums, root.code.length * 4);
    return { ok: true, data, count: root.code.length, bounds, nodes: count };
  } catch (e) {
    if (e instanceof Unsupported) return { ok: false, reason: e.message };
    return { ok: false, reason: String(e?.message || e) };
  }
}

// ------------------------------------------------------- the interpreter

// D(i) reads number i out of the data texture (1024 wide). uCount is the
// instruction count; the numbers start at 4 * uCount.
export const SDF_VM = /* glsl */ `
uniform highp sampler2D uData;
uniform int uCount;
float D(int i){return texelFetch(uData,ivec2(i&1023,i>>10),0).r;}
float boxSd(vec3 q){return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float poly(vec2 p,int o,int n){vec2 v0=vec2(D(o),D(o+1));float d=dot(p-v0,p-v0),s=1.;
  for(int i=0,j=n-1;i<n;j=i,i++){vec2 vi=vec2(D(o+2*i),D(o+2*i+1)),vj=vec2(D(o+2*j),D(o+2*j+1));
    vec2 e=vj-vi,w=p-vi,b=w-e*clamp(dot(w,e)/max(dot(e,e),1e-12),0.,1.);d=min(d,dot(b,b));
    bvec3 c=bvec3(p.y>=vi.y,p.y<vj.y,e.x*w.y>e.y*w.x);if(all(c)||all(not(c)))s=-s;}
  return s*sqrt(d);}
float bx2(vec2 p,int k){vec2 lo=vec2(D(k),D(k+1)),hi=vec2(D(k+2),D(k+3));vec2 q=abs(p-(lo+hi)*.5)-(hi-lo)*.5;return length(max(q,0.))+min(max(q.x,q.y),0.);}
// a region at o: loops, then (n, at, box) per loop; holes cut the outline.
// Well clear of the outline's box, the box distance is a safe step (the margin
// keeps a ray from ever "landing" on the box itself); a hole whose box cannot
// change the answer is skipped.
float region(vec2 p,int o,int base){int loops=int(D(o));
  float bd=bx2(p,o+3),m=.02*length(vec2(D(o+5)-D(o+3),D(o+6)-D(o+4)))+1e-3;
  if(bd>m)return bd;
  float d=poly(p,base+int(D(o+2)),int(D(o+1)));
  for(int k=1;k<loops;k++){int q=o+1+6*k;float hb=bx2(p,q+2);if(hb>0.&&-hb<=d)continue;d=max(d,-poly(p,base+int(D(q+1)),int(D(q))));}
  return d;}
float leafSd(int type,vec3 p,int o,int base){
  if(type==1){vec3 s=vec3(D(o),D(o+1),D(o+2))*.5;return boxSd(abs(p-s)-s);}
  if(type==2){float r=D(o),h=D(o+1);vec2 d=vec2(length(p.xy)-r,abs(p.z-h*.5)-h*.5);return min(max(d.x,d.y),0.)+length(max(d,0.));}
  if(type==3){float r1=D(o),r2=D(o+1),hh=D(o+2)*.5;vec2 q=vec2(length(p.xy),p.z-hh);vec2 k1=vec2(r2,hh),k2=vec2(r2-r1,2.*hh);
    vec2 ca=vec2(q.x-min(q.x,q.y<0.?r1:r2),abs(q.y)-hh);vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);
    float s=(cb.x<0.&&ca.y<0.)?-1.:1.;return s*sqrt(min(dot(ca,ca),dot(cb,cb)));}
  if(type==4)return length(p)-D(o);
  if(type==5){vec2 q=vec2(length(p.xy)-D(o),p.z);return length(q)-D(o+1);}
  if(type==6){float h=D(o);float d2=region(p.xy,o+1,base);vec2 w=vec2(d2,abs(p.z-h*.5)-h*.5);return min(max(w.x,w.y),0.)+length(max(w,0.));}
  if(type==7){float d=region(vec2(length(p.xy),p.z),o+3,base);int m=int(D(o));
    if(m==0)return d;float wc=dot(p.xy,vec2(D(o+1),D(o+2)));return max(d,m==1?max(-p.y,wc):min(-p.y,wc));}
  if(type==8){int n=int(D(o));float d=-1e9;for(int i=0;i<n;i++){int k=o+1+4*i;d=max(d,dot(p,vec3(D(k),D(k+1),D(k+2)))+D(k+3));}return d;}
  return 1e9;}
float sdf(vec3 p){
  float st[${SDF_STACK}];int sp=0;int base=uCount*4;
  for(int pc=0;pc<uCount;pc++){
    int i4=pc*4;int op=int(D(i4));
    if(op==1){int t=int(D(i4+1)),o=base+int(D(i4+2)),x=int(D(i4+3));vec3 q=p;float f=1.;
      if(x>=0){int b=base+x;vec4 h=vec4(p,1.);q=vec3(dot(h,vec4(D(b),D(b+1),D(b+2),D(b+3))),dot(h,vec4(D(b+4),D(b+5),D(b+6),D(b+7))),dot(h,vec4(D(b+8),D(b+9),D(b+10),D(b+11))));f=D(b+12);}
      st[sp]=leafSd(t,q,o,base)*f;sp++;}
    else if(op==5){int b=base+int(D(i4+1));vec3 lo=vec3(D(b),D(b+1),D(b+2)),hi=vec3(D(b+3),D(b+4),D(b+5));
      float bd=boxSd(abs(p-(lo+hi)*.5)-(hi-lo)*.5);float top=st[sp-1];
      if(D(i4+2)<.5?bd>=top:bd>=abs(top))pc+=int(D(i4+3));}
    else{sp--;float b=st[sp],a=st[sp-1];st[sp-1]=op==2?min(a,b):op==3?max(a,-b):max(a,b);}
  }
  return sp>0?st[0]:1e9;}
`;

// ----------------------------------------------------------------- helpers

// Douglas-Peucker on a closed loop: drop points while the outline moves less
// than tol (a hair of its size), tightening no further than 96 points' worth.
export function thinLoop(pts, rel = 0.0015, cap = 96) {
  if (pts.length <= 24) return pts;
  const b = bbox2(pts);
  const size = Math.hypot(b[2] - b[0], b[3] - b[1]) || 1;
  // split the loop at its two farthest-apart points (from the first one)
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const run = (tol) => {
    const keep = new Uint8Array(pts.length);
    keep[0] = keep[far] = 1;
    const stack = [[0, far], [far, pts.length]];
    while (stack.length) {
      const [i, j] = stack.pop();
      const A = pts[i], B = pts[j % pts.length];
      const ex = B[0] - A[0], ey = B[1] - A[1], L = Math.hypot(ex, ey) || 1e-12;
      let best = -1, bd = tol;
      for (let k = i + 1; k < j; k++) {
        const d = Math.abs((pts[k][0] - A[0]) * ey - (pts[k][1] - A[1]) * ex) / L;
        if (d > bd) { bd = d; best = k; }
      }
      if (best >= 0) { keep[best] = 1; stack.push([i, best], [best, j]); }
    }
    return pts.filter((_, i) => keep[i]);
  };
  let tol = rel * size, out = run(tol);
  while (out.length > cap && tol < size * 0.02) { tol *= 1.6; out = run(tol); }
  return out.length >= 3 ? out : pts;
}

function bbox2(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

function transformBox(lo, hi, M) {
  const out = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  const v = new Vector3();
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? hi[0] : lo[0], i & 2 ? hi[1] : lo[1], i & 4 ? hi[2] : lo[2]).applyMatrix4(M);
    for (let k = 0; k < 3; k++) { out.lo[k] = Math.min(out.lo[k], v.getComponent(k)); out.hi[k] = Math.max(out.hi[k], v.getComponent(k)); }
  }
  return out;
}

// 1 / the largest stretch of the inverse map's 3x3 part (its top singular
// value, by power iteration on A^T A): what turns a local distance back into
// a safe world one. A rigid placement is 1.
function stretch(inv) {
  const e = inv.elements;
  const A = [[e[0], e[4], e[8]], [e[1], e[5], e[9]], [e[2], e[6], e[10]]];
  let v = [0.577, 0.577, 0.577];
  let s = 1;
  for (let it = 0; it < 24; it++) {
    const Av = A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    const w = [0, 1, 2].map((j) => A[0][j] * Av[0] + A[1][j] * Av[1] + A[2][j] * Av[2]);
    const len = Math.hypot(...w) || 1;
    v = w.map((x) => x / len);
    s = Math.sqrt(len);
  }
  return 1 / Math.max(s, 1e-9);
}

// Points on a shape's surface (enough to hull): corners, rims, outlines.
function samplePoints(n, M, out) {
  if (!n) return;
  const add = (x, y, z) => out.push(new Vector3(x, y, z).applyMatrix4(M));
  const ring = (r, z, k = 32) => { for (let i = 0; i < k; i++) { const a = (2 * Math.PI * i) / k; add(r * Math.cos(a), r * Math.sin(a), z); } };
  switch (n.kind) {
    case "xform": return samplePoints(n.child, new Matrix4().multiplyMatrices(M, n.matrix), out);
    case "edgeop": return samplePoints(n.child, M, out);
    case "group": case "hull": for (const c of n.children) samplePoints(c, M, out); return;
    case "op":
      if (n.operation === "UNION") for (const c of n.children) samplePoints(c, M, out);
      else samplePoints(n.children[0], M, out);      // a cut or crossing: its first body's points (an outer bound)
      return;
    case "prim": {
      const q = n.params || {};
      if (n.code === "P.CU") { for (let i = 0; i < 8; i++) add(i & 1 ? q.sizeX : 0, i & 2 ? q.sizeY : 0, i & 4 ? q.sizeZ : 0); return; }
      if (n.code === "P.CY") { ring(q.radius, 0); ring(q.radius, q.height); return; }
      if (n.code === "P.CO") { if (q.radiusBottom > 0) ring(q.radiusBottom, 0); else add(0, 0, 0); if (q.radiusTop > 0) ring(q.radiusTop, q.height); else add(0, 0, q.height); return; }
      if (n.code === "P.S") {
        const r = q.radius;
        for (let i = 1; i < 8; i++) { const t = (Math.PI * i) / 8; ring(r * Math.sin(t), r * Math.cos(t), 24); }
        add(0, 0, r); add(0, 0, -r); return;
      }
      if (n.code === "P.T") {
        const R = q.majorRadius, r = q.tubeRadius;
        for (let i = 0; i < 8; i++) { const t = (2 * Math.PI * i) / 8; ring(R + r * Math.cos(t), r * Math.sin(t), 32); }
        return;
      }
      throw new Unsupported(`hull of ${n.code}`);
    }
    case "prism": for (const [x, y] of n.pts) { add(x, y, 0); add(x, y, n.h); } return;
    case "revolve": for (const [r, z] of n.pts) ring(Math.abs(r), z, 32); return;
    default: throw new Unsupported(`hull of ${n.kind}`);
  }
}

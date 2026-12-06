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
  // Colours, as colorize() threads them down the tree (a piece takes its own
  // colour, else its nearest coloured ancestor's): palette slot 1-15, 0 the
  // model's default. The slot rides in the LEAF opcode's high bits.
  const palette = [];
  const slot = (c) => {
    if (typeof c !== "string" || !c) return 0;
    let i = palette.indexOf(c);
    if (i < 0) { if (palette.length >= 15) return 0; palette.push(c); i = palette.length - 1; }
    return i + 1;
  };
  let col = null;                       // the colour in force while visiting

  // Each visit returns { code: [[op,a,b,c], ...], lo, hi }: postfix code and world box.
  const visit = (n, M) => {
    if (!n || typeof n !== "object") throw new Unsupported("empty shape");
    if (++count > maxNodes) throw new Unsupported(`more than ${maxNodes} pieces`);
    const outer = col;
    if (n.color) col = n.color;
    try { return visitKind(n, M); } finally { col = outer; }
  };
  const visitKind = (n, M) => {
    switch (n.kind) {
      case "xform": return visit(n.child, new Matrix4().multiplyMatrices(M, n.matrix));
      case "group": return combine("UNION", n.children, M);
      case "op": return combine(n.operation, n.children, M);
      case "edgeop": return edged(n, M);
      case "prim": return leaf(...prim(n, NO_EDGES), M);
      case "prism": return leaf(LEAF.PRISM, prismData(n, NO_EDGES), prismBox(n), M);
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
    return { code: [[OP.LEAF + 16 * slot(col), type, at, xf]], ...transformBox(lo, hi, M) };
  };

  const combine = (operation, children, M) => {
    const kids = children.filter(Boolean).map((c) => visit(c, M));
    if (!kids.length) throw new Unsupported("empty boolean");
    if (kids.length === 1) return kids[0];
    const op = { UNION: OP.UNION, SUBTRACT: OP.SUB, INTERSECT: OP.INTER }[operation];
    if (!op) throw new Unsupported(`boolean ${operation}`);
    // Many pieces (a QR's squares, a grid of holes): a box tree, so one box
    // test skips a whole cluster instead of every piece being tested in turn.
    // A union is regrouped as a tree of unions; many cutters become one union
    // of cutters (a - b - c = a - (b | c)), then one cut.
    if (op === OP.UNION && kids.length > 6) return boxTree(kids);
    if (op === OP.SUB && kids.length > 7) {
      const tools = boxTree(kids.slice(1));
      return joinPair(kids[0], tools, OP.SUB);
    }
    const [head, ...rest] = kids;
    const code = [...head.code];
    const lo = head.lo.slice(), hi = head.hi.slice();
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

  // Fillets and chamfers. The common ones have an honest distance: the rim
  // where an extrusion's side meets its top or bottom cap (a box, a cylinder,
  // an extruded outline; edges "top", "bottom" or all), and a box's upright
  // edges ("z"). Each leaf of those kinds carries six numbers, [kind, size]
  // for top, bottom and upright (kind 1 fillet, 2 chamfer). Any other pick
  // (edges by point, "x", a face set) still shows sharp.
  const edged = (n, M) => {
    const e = NO_EDGES.slice();
    let c = n;
    for (; c?.kind === "edgeop"; c = c.child) {
      if (c.color) col = c.color;
      const kind = c.code === "F" ? 1 : c.code === "CH" ? 2 : 0;
      const amt = +c.amount;
      if (!kind || !(amt > 0) || (c.faces != null && c.faces !== "all")) continue;
      const pick = c.edges == null || c.edges === "all" || c.edges === "convex" ? ["top", "bottom", "z"]
        : typeof c.edges === "string" ? [c.edges] : [];
      for (const w of pick) {
        const i = { top: 0, bottom: 2, z: 4 }[w];
        if (i != null && !e[i]) { e[i] = kind; e[i + 1] = amt; }
      }
    }
    if (c?.color) col = c.color;
    if (c?.kind === "prim" && (c.code === "P.CU" || c.code === "P.CY")) return leaf(...prim(c, e), M);
    if (c?.kind === "prism") return leaf(LEAF.PRISM, prismData(c, e), prismBox(c), M);
    return visit(c, M);                         // shown sharp
  };

  // a then b, joined by op, with b skipped when its box says it cannot matter
  const joinPair = (a, b, op) => {
    const code = [...a.code];
    if (op !== OP.INTER) code.push([OP.TEST, push(...b.lo, ...b.hi), op === OP.UNION ? 0 : 1, b.code.length + 1]);
    code.push(...b.code, [op, 0, 0, 0]);
    const lo = a.lo.slice(), hi = a.hi.slice();
    if (op === OP.UNION) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], b.lo[i]); hi[i] = Math.max(hi[i], b.hi[i]); }
    return { code, lo, hi };
  };
  // pieces split in halves along their spread's longest axis, unioned as a tree
  const boxTree = (list) => {
    if (list.length === 1) return list[0];
    if (list.length <= 3) return list.slice(1).reduce((acc, k) => joinPair(acc, k, OP.UNION), list[0]);
    const c = list.map((k) => k.lo.map((v, i) => (v + k.hi[i]) / 2));
    const span = [0, 1, 2].map((i) => Math.max(...c.map((p) => p[i])) - Math.min(...c.map((p) => p[i])));
    const ax = span.indexOf(Math.max(...span));
    const order = list.map((k, i) => [c[i][ax], k]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    const half = order.length >> 1;
    return joinPair(boxTree(order.slice(0, half)), boxTree(order.slice(half)), OP.UNION);
  };

  // ---------------------------------------------------------- primitives
  const prim = (n, e) => {
    const q = n.params || {};
    switch (n.code) {
      case "P.CU": return [LEAF.BOX, push(q.sizeX, q.sizeY, q.sizeZ, ...e), [[0, 0, 0], [q.sizeX, q.sizeY, q.sizeZ]]];
      case "P.CY": return [LEAF.CYL, push(q.radius, q.height, ...e), [[-q.radius, -q.radius, 0], [q.radius, q.radius, q.height]]];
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

  // A region: [loops, (segments, at, x0, y0, x1, y1) per loop]; the first loop
  // is the outline, the rest are holes, and a loop's box lets the GPU skip it
  // from afar. A loop is SEGMENTS, 8 numbers each, so arcs and circles stay
  // true curves (sampled into chords they shade as bands):
  //   [0, ax, ay, bx, by, 0, 0, 0]       a line a -> b
  //   [1, ax, ay, bx, by, cx, cy, sweep] an arc about c, sweep radians (+ CCW)
  //   [2, 0, 0, 0, 0, cx, cy, r]         a whole circle
  // The first number also carries the piece's face, 4 * face on top of the
  // kind: one per drawn piece, so the seam where an arc runs into a line can
  // be drawn. The chords of one bezier, or of a sampled curve, share a face.
  // Beziers become short lines. A plain point outline of sampled curves (code
  // that samples its own arcs) is thinned first, or every pixel walks hundreds.
  const region = (n) => {
    const loops = [{ pts: n.pts, segs: n.segs }, ...(n.holes || [])];
    const out = [loops.length];
    const at = [];
    for (const l of loops) {
      if (!Array.isArray(l?.pts) || l.pts.length < 3) throw new Unsupported("outline");
      const sg = loopSegs(l);
      at.push([sg.length, push(...sg.flat()), ...bbox2(l.pts)]);
    }
    for (const a of at) out.push(...a);
    return out;
  };
  const prismData = (n, e) => { const r = region(n); return push(n.h, ...e, ...r); };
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
    return { code: [[OP.LEAF + 16 * slot(col), LEAF.PLANES, at, -1]], lo, hi };
  };

  try {
    const root = visit(shape, new Matrix4());
    // the stack the program needs (each LEAF pushes, each combine pops one)
    let sp = 0, deep = 0;
    for (const [op] of root.code) { if ((op & 15) === OP.LEAF) deep = Math.max(deep, ++sp); else if (op !== OP.TEST) sp--; }
    if (deep > SDF_STACK) return { ok: false, reason: `nested ${deep} deep` };
    const pad = 0.02 * Math.max(...root.hi.map((h, i) => h - root.lo[i]), 1) + 0.5;
    const bounds = [root.lo.map((v) => v - pad), root.hi.map((v) => v + pad)];
    if (!bounds.flat().every(Number.isFinite)) return { ok: false, reason: "no size" };
    const data = new Float32Array(root.code.length * 4 + nums.length);
    root.code.forEach((ins, i) => data.set(ins, i * 4));
    data.set(nums, root.code.length * 4);
    return { ok: true, data, count: root.code.length, bounds, nodes: count, palette };
  } catch (e) {
    if (e instanceof Unsupported) return { ok: false, reason: e.message };
    return { ok: false, reason: String(e?.message || e) };
  }
}

// ------------------------------------------------------- the interpreter

// sdD(i) reads number i out of the data texture (1024 wide). uCount is the
// instruction count; the numbers start at 4 * uCount.
export const SDF_VM = /* glsl */ `
uniform highp sampler2D uData;
uniform int uCount;
float sdD(int i){return texelFetch(uData,ivec2(i&1023,i>>10),0).r;}
float boxSd(vec3 q){return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float cr2(vec2 a,vec2 b){return a.x*b.y-a.y*b.x;}
// a closed loop of n segments at o: distance to the nearest piece; inside by
// crossings of the chords, flipped again inside each arc's bulge (the sliver
// between an arc and its chord), which makes the sign exact for true arcs
int sdG,sdZ,sdF;
float poly(vec2 p,int o,int n){float d=1e20,dn;bool inside=false;int g=0;
  for(int i=0;i<n;i++){int k=o+8*i;int t=int(sdD(k));int f=t>>2;t&=3;vec2 A=vec2(sdD(k+1),sdD(k+2)),B=vec2(sdD(k+3),sdD(k+4)),C=vec2(sdD(k+5),sdD(k+6));float s=sdD(k+7);
    if(t==2){float l=length(p-C);dn=abs(l-s);if(dn<d){d=dn;g=f;}if(l<s)inside=!inside;continue;}
    if((A.y>p.y)!=(B.y>p.y)&&p.x<A.x+(p.y-A.y)*(B.x-A.x)/(B.y-A.y))inside=!inside;
    if(t==0){vec2 e=B-A,w=p-A;dn=length(w-e*clamp(dot(w,e)/max(dot(e,e),1e-12),0.,1.));if(dn<d){d=dn;g=f;}continue;}
    vec2 a=A-C,v=p-C;float r=length(a),l=length(v);
    float ang=atan(cr2(a,v),dot(a,v));if(s<0.)ang=-ang;if(ang<0.)ang+=6.2831853;
    dn=ang<=abs(s)?abs(l-r):min(length(p-A),length(p-B));if(dn<d){d=dn;g=f;}
    if(l<r){float h=s*.5;vec2 M=C+vec2(a.x*cos(h)-a.y*sin(h),a.x*sin(h)+a.y*cos(h));if(cr2(B-A,M-A)*cr2(B-A,p-A)>0.)inside=!inside;}}
  sdG=g;return inside?-d:d;}
float bx2(vec2 p,int k){vec2 lo=vec2(sdD(k),sdD(k+1)),hi=vec2(sdD(k+2),sdD(k+3));vec2 q=abs(p-(lo+hi)*.5)-(hi-lo)*.5;return length(max(q,0.))+min(max(q.x,q.y),0.);}
// a region at o: loops, then (n, at, box) per loop; holes cut the outline.
// Well clear of the outline's box, the box distance is a safe step (the margin
// keeps a ray from ever "landing" on the box itself); a hole whose box cannot
// change the answer is skipped.
float region(vec2 p,int o,int base){int loops=int(sdD(o));
  float bd=bx2(p,o+3),m=.02*length(vec2(sdD(o+5)-sdD(o+3),sdD(o+6)-sdD(o+4)))+1e-3;
  if(bd>m){sdG=0;return bd;}
  float d=poly(p,base+int(sdD(o+2)),int(sdD(o+1)));int g=sdG;
  for(int k=1;k<loops;k++){int q=o+1+6*k;float hb=bx2(p,q+2);if(hb>0.&&-hb<=d)continue;float hd=-poly(p,base+int(sdD(q+1)),int(sdD(q)));if(hd>d){d=hd;g=sdG;}}
  sdG=g;return d;}
// an extrusion from z=0 to h of a 2D distance d2, its rim with the nearer cap
// filleted or chamfered by the edge block at e: [kind, size] top, then bottom
float capSd(float d2,float z,float h,int e){bool top=z>h*.5;float dz=top?z-h:-z;
  float k=top?sdD(e):sdD(e+2),r=min(top?sdD(e+1):sdD(e+3),h*.5);
  if(k>1.5){float m=max(d2,dz),c=(d2+dz+r)*.70710678;sdZ=c>m?(top?3:4):dz>d2?(top?1:2):0;return max(m,c);}
  vec2 w=vec2(d2,dz)+r*k;sdZ=(k>.5&&w.x>0.&&w.y>0.)?(top?3:4):w.y>w.x?(top?1:2):0;return min(max(w.x,w.y),0.)+length(max(w,0.))-r*k;}
// sdF: the face of the piece nearest the last point leafSd() looked at (0: not
// told apart). A cap is one face; a wall, and the rounded or cut rim above it,
// is one per outline piece (sdG) or box side. The lines of a model are where
// this number changes, so a curve running into a flat shows its seam.
int fz(int g){return (sdZ==1||sdZ==2)?sdZ:8*(g+1)+sdZ;}
float leafSd(int type,vec3 p,int o,int base){
  sdF=0;
  if(type==1){vec3 s=vec3(sdD(o),sdD(o+1),sdD(o+2))*.5;vec2 q=abs(p.xy-s.xy)-s.xy;float k=sdD(o+7),r=min(sdD(o+8),min(s.x,s.y));float d2;bool c;
    if(k>1.5){float m=max(q.x,q.y),h=(q.x+q.y+r)*.70710678;c=h>m;d2=max(m,h);}else{q+=r*k;c=k>.5&&q.x>0.&&q.y>0.;d2=length(max(q,0.))+min(max(q.x,q.y),0.)-r*k;}
    int g=c?4+(p.x>s.x?1:0)+(p.y>s.y?2:0):q.x>q.y?(p.x>s.x?0:1):(p.y>s.y?2:3);
    float d=capSd(d2,p.z,sdD(o+2),o+3);sdF=fz(g);return d;}
  if(type==2){float d=capSd(length(p.xy)-sdD(o),p.z,sdD(o+1),o+2);sdF=fz(0);return d;}
  if(type==3){float r1=sdD(o),r2=sdD(o+1),hh=sdD(o+2)*.5;vec2 q=vec2(length(p.xy),p.z-hh);vec2 k1=vec2(r2,hh),k2=vec2(r2-r1,2.*hh);
    vec2 ca=vec2(q.x-min(q.x,q.y<0.?r1:r2),abs(q.y)-hh);vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);
    float s=(cb.x<0.&&ca.y<0.)?-1.:1.;return s*sqrt(min(dot(ca,ca),dot(cb,cb)));}
  if(type==4)return length(p)-sdD(o);
  if(type==5){vec2 q=vec2(length(p.xy)-sdD(o),p.z);return length(q)-sdD(o+1);}
  if(type==6){float d2=region(p.xy,o+7,base);float d=capSd(d2,p.z,sdD(o),o+1);sdF=fz(sdG);return d;}
  if(type==7){float d=region(vec2(length(p.xy),p.z),o+3,base);int m=int(sdD(o));sdF=8*(sdG+1);
    if(m==0)return d;float wc=dot(p.xy,vec2(sdD(o+1),sdD(o+2)));float w=m==1?max(-p.y,wc):min(-p.y,wc);if(w>d)sdF=1;return max(d,w);}
  if(type==8){int n=int(sdD(o));float d=-1e9;for(int i=0;i<n;i++){int k=o+1+4*i;d=max(d,dot(p,vec3(sdD(k),sdD(k+1),sdD(k+2)))+sdD(k+3));}return d;}
  return 1e9;}
// the palette slot (0 = the model's own colour) of the surface nearest the
// last point sdf() looked at: a union takes the nearer piece's, a cut or a
// crossing keeps the body's (the cutter's walls are the body's faces).
// sdfFeat is that surface's face: sdF, with its piece's number above bit 14;
// a cut's walls are the cutter's faces. Both ride one int per stack entry.
int sdfSlot,sdfFeat;
float sdf(vec3 p){
  float st[${SDF_STACK}];int cs[${SDF_STACK}];int sp=0;int base=uCount*4;
  for(int pc=0;pc<uCount;pc++){
    int i4=pc*4;int op=int(sdD(i4));int slot=op>>4;op&=15;
    if(op==1){int t=int(sdD(i4+1)),o=base+int(sdD(i4+2)),x=int(sdD(i4+3));vec3 q=p;float f=1.;
      if(x>=0){int b=base+x;vec4 h=vec4(p,1.);q=vec3(dot(h,vec4(sdD(b),sdD(b+1),sdD(b+2),sdD(b+3))),dot(h,vec4(sdD(b+4),sdD(b+5),sdD(b+6),sdD(b+7))),dot(h,vec4(sdD(b+8),sdD(b+9),sdD(b+10),sdD(b+11))));f=sdD(b+12);}
      st[sp]=leafSd(t,q,o,base)*f;cs[sp]=slot|(sdF<<4)|(pc<<18);sp++;}
    else if(op==5){int b=base+int(sdD(i4+1));vec3 lo=vec3(sdD(b),sdD(b+1),sdD(b+2)),hi=vec3(sdD(b+3),sdD(b+4),sdD(b+5));
      float bd=boxSd(abs(p-(lo+hi)*.5)-(hi-lo)*.5);float top=st[sp-1];
      if(sdD(i4+2)<.5?bd>=top:bd>=abs(top))pc+=int(sdD(i4+3));}
    else{sp--;float b=st[sp],a=st[sp-1];if(op==2){if(b<a)cs[sp-1]=cs[sp];}else if((op==3?-b:b)>a)cs[sp-1]=(cs[sp-1]&15)|(cs[sp]&-16);st[sp-1]=op==2?min(a,b):op==3?max(a,-b):max(a,b);}
  }
  sdfSlot=sp>0?cs[0]&15:0;sdfFeat=sp>0?cs[0]>>4:0;
  return sp>0?st[0]:1e9;}
`;

// ----------------------------------------------------------------- helpers

const NO_EDGES = [0, 0, 0, 0, 0, 0];
const FACES = 2000;                        // face numbers wrap here (they share an int with the piece's number)
const SMOOTH_TURN = (20 * Math.PI) / 180;  // a point outline turning less than this is a sampled curve

function loopSegs(l) {
  const out = [];
  let face = 0;
  const line = (a, b) => { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9) out.push([4 * face, a[0], a[1], b[0], b[1], 0, 0, 0]); };
  if (Array.isArray(l.segs) && l.segs.length) {
    for (const sg of l.segs) {
      const [a, b] = sg.p;
      face = (face + 1) % FACES;
      if (sg.t === "line") line(a, b);
      else if (sg.t === "arc") out.push([1 + 4 * face, a[0], a[1], b[0], b[1], sg.c[0], sg.c[1], sweepOf(sg)]);
      else if (sg.t === "circle") out.push([2 + 4 * face, 0, 0, 0, 0, sg.c[0], sg.c[1], Math.hypot(a[0] - sg.c[0], a[1] - sg.c[1])]);
      else if (sg.t === "bezier") {
        const [p0, p1, p2, p3] = sg.p;
        let prev = p0;
        for (let k = 1; k <= 12; k++) {
          const t = k / 12, u = 1 - t;
          const q = [0, 1].map((j) => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]);
          line(prev, q); prev = q;
        }
      } else throw new Unsupported(`outline piece ${sg.t}`);
    }
  } else {
    // a plain point outline: a new face at each real corner; a gentle turn is
    // a curve somebody sampled, and stays one face
    const pts = thinLoop(l.pts), n = pts.length;
    const corner = (i) => {
      const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n];
      const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
      return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > SMOOTH_TURN;
    };
    let start = 0;
    while (start < n && !corner(start)) start++;      // begin at a corner, so no face is split by the loop's own start
    for (let j = 0; j < n; j++) {
      const i = (start + j) % n;
      if (corner(i)) face = (face + 1) % FACES;
      line(pts[i], pts[(i + 1) % n]);
    }
  }
  if (!out.length) throw new Unsupported("outline");
  return out;
}

// signed sweep of an arc, radians: + counter-clockwise (as src/dsl.js)
function sweepOf(sg) {
  const [a, b] = sg.p, c = sg.c;
  const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
  const ccw = (((a1 - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
  return sg.cw ? ccw - 2 * Math.PI : ccw;
}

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

// The detailed shelf shapes of the cookie cutter panel (viewer/cutterdoor.js),
// built from plain parts: ellipses, circles, capsules.
//
//   node tools/cutter-shapes.mjs            rewrite the block in cutterdoor.js
//   node tools/cutter-shapes.mjs out.svg    also draw them, to look at
//
// The simple shapes (star, heart, moon...) are a few lines of arithmetic in
// cutterdoor.js itself. A bee with wings, antennae and stripes is not one
// curve, it is several parts joined, and joining outlines needs a polygon
// clipper, which the panel must not wait for before it can draw its shelf.
// So the joining happens HERE, once, with the same Clipper (manifold-3d's
// CrossSection) the kits use, and the finished loops are written into
// cutterdoor.js between the SHAPES markers. Change a part below and run it.
//
// Rules every shape keeps, so it makes a cutter that prints first time:
//   - one outline, with inside corners rounded (r 1.2) and no neck under 3 mm
//   - every gap the dough has to fill is 3 mm or more
//   - detail (the "hole" loops: stripes, eyes, spots) sits 3 mm or more inside
//     the outline, so a stamp's plate and the inner blades have room for it

import { readFileSync, writeFileSync } from "node:fs";

const Module = (await import("manifold-3d")).default;
const wasm = await Module();
wasm.setup();
const CS = wasm.CrossSection;

const TAU = Math.PI * 2;
const ellipse = (cx, cy, rx, ry, rot = 0, n = 96) => {
  const c = Math.cos((rot * Math.PI) / 180), s = Math.sin((rot * Math.PI) / 180);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU, x = rx * Math.cos(a), y = ry * Math.sin(a);
    return [cx + x * c - y * s, cy + x * s + y * c];
  });
};
const circle = (cx, cy, r, n = 64) => ellipse(cx, cy, r, r, 0, n);
// a stroke from a to b, r either side, round ends
const capsule = ([ax, ay], [bx, by], r, n = 24) => {
  const a = Math.atan2(by - ay, bx - ax), pts = [];
  for (let i = 0; i <= n; i++) { const t = a + Math.PI / 2 + (i / n) * Math.PI; pts.push([ax + r * Math.cos(t), ay + r * Math.sin(t)]); }
  for (let i = 0; i <= n; i++) { const t = a - Math.PI / 2 + (i / n) * Math.PI; pts.push([bx + r * Math.cos(t), by + r * Math.sin(t)]); }
  return pts;
};
// a smooth curve through points, as a stroke (Catmull-Rom, then capsules)
const curve = (pts, r, steps = 10) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out.slice(1).map((b, i) => capsule(out[i], b, r, 8));
};
// a closed smooth loop through points (Catmull-Rom)
const blob = (pts, steps = 12) => {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < steps; k++) {
      const t = k / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  return out;
};

const area2 = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } return a; };
const ccw = (p) => (area2(p) > 0 ? p : p.slice().reverse());
const union = (parts) => new CS(parts.map(ccw), "Positive");
const round = (cs, inR, outR = 0) => {
  let r = cs;
  if (inR) r = r.offset(inR, "Round", 2, 32).offset(-inR, "Round", 2, 32);      // inside corners
  if (outR) r = r.offset(-outR, "Round", 2, 32).offset(outR, "Round", 2, 32);   // outside corners, thin tips
  return r;
};
const loopsOf = (cs, tol = 0.06) => cs.simplify(tol).toPolygons().filter((p) => p.length >= 3)
  .map((p) => p.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]));

// ------------------------------------------------------------------ bee
// Facing right: a striped body, a round head with an eye, a smile and two
// antennae, two veined wings over the back, a little stinger.
function bee() {
  const body = ellipse(-3, -5, 22, 15.5, -4);
  const head = circle(22, -1, 11.5);
  const sting = [[-22, -1.5], [-35, -8.5], [-22.5, -11.5]];
  const wingBack = ellipse(-10.5, 14.5, 9.5, 13.5, 30);
  const wingFront = ellipse(2.5, 16, 9, 14, -12);
  const antL = curve([[19, 8], [19.8, 15.5], [18.6, 22.5]], 1.7);
  const antR = curve([[26, 7.5], [30, 14.5], [34.5, 18.8]], 1.7);
  const tips = [circle(18.4, 24.2, 3.1), circle(35.6, 19.8, 3.1)];
  const outline = round(union([body, head, sting, wingBack, wingFront, ...antL, ...antR, ...tips]), 1.4, 1.0);
  // detail, all well inside
  const bodyIn = union([ellipse(-3, -5, 19, 12.5, -4)]);
  const stripe = (x0, x1) => bodyIn.intersect(new CS([ccw([[x0, -40], [x1, -40], [x1, 40], [x0, 40]])], "Positive"));
  const stripes = [stripe(-17, -11), stripe(-6, 0), stripe(5, 11)].map((s) => round(s, 0, 1.2));
  const veins = [ellipse(-11, 15, 5.6, 9, 30), ellipse(2.8, 16.6, 5.2, 9.5, -12)].map((e) => union([e]));
  const eye = union([circle(25.5, 1.5, 2.4)]);
  const smile = union(curve([[19.5, -5.5], [23, -7.6], [27.5, -5.2]], 0.9, 8));
  return { outline, detail: [...stripes, ...veins, eye, smile] };
}

// ------------------------------------------------------------- dinosaur
// A long-necked dinosaur facing right, drawn as one smooth body: a tail that
// tapers to a rounded tip, a high back, a neck curving up to a round head,
// four sturdy legs with round feet. Spots on its back, an eye, a smile.
function dinosaur() {
  const body = blob([
    [-23, 6.5], [-12, 14.5], [-2, 17.5], [8, 16], [15, 13.5], [18.5, 21], [21, 29.5], [24.5, 35],
    [31.5, 37.5], [37, 35], [37.5, 31], [33, 29], [28.5, 28.5], [26.5, 23.5], [25.5, 14], [24, 5],
    [21, -3], [12, -9], [0, -10.5], [-12, -9], [-20, -4], [-24, 1],
  ], 14);
  const head = circle(31.5, 32.8, 5.6);
  // the tail: thick where it leaves the body, curling up to a round tip
  const tail = [[-18, 3, 7], [-26, 4.2, 5], [-32, 6.2, 3.4], [-36.5, 9.5, 2.3]];
  const tailParts = tail.slice(1).flatMap((b, i) => {
    const a = tail[i], parts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; parts.push(circle(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 40)); }
    return parts;
  });
  const legs = [
    capsule([20, -2], [21.5, -21], 4.4), capsule([9.5, -6], [9, -21.5], 4),
    capsule([-7, -6], [-7.5, -21], 4.4), capsule([-18, -3], [-19.5, -20.5], 4),
  ];
  const outline = round(union([body, head, ...tailParts, ...legs]), 1.6, 1.2);
  const spots = [circle(-8, 8, 3.2), circle(2, 9.5, 2.6), circle(-16, 4, 2.3), circle(10.5, 6, 2.1), circle(-1, 1.5, 1.8)].map((c) => union([c]));
  const eye = union([circle(32.5, 33.5, 1.5)]);
  return { outline, detail: [...spots, eye] };
}

const SHAPES = { bee, dinosaur };
const built = {};
for (const [id, make] of Object.entries(SHAPES)) {
  const { outline, detail } = make();
  const outer = loopsOf(outline).filter((p) => area2(p) > 0);   // an enclosed pocket is filled: the cutter goes round the outside
  if (outer.length !== 1) throw new Error(`${id}: the outline came out as ${outer.length} pieces: ${outer.map((p) => p.length + " pts near " + p[0]).join("; ")}`);
  const room = outline.offset(-2.4, "Round", 2, 32);
  const holes = [];
  for (const d of detail) {
    const inside = d.intersect(room);
    if (Math.abs(inside.area() - d.area()) > 0.05 * d.area()) console.warn(`${id}: a detail runs closer than 2.4 mm to the edge`);
    for (const p of loopsOf(inside, 0.05)) if (area2(p) > 2) holes.push(p);
  }
  built[id] = { outline: outer[0], holes };
  const xs = outer[0].map((p) => p[0]), ys = outer[0].map((p) => p[1]);
  console.log(`${id}: ${outer[0].length} points, ${holes.length} detail loops, ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)} x ${(Math.max(...ys) - Math.min(...ys)).toFixed(1)} mm`);
}

const lit = (p) => "[" + p.map(([x, y]) => `[${x},${y}]`).join(",") + "]";
const block = `// <SHAPES> written by tools/cutter-shapes.mjs: change the parts there, not these numbers
const BUILT = {
${Object.entries(built).map(([id, s]) => `  ${id}: {\n    outline: ${lit(s.outline)},\n    holes: [\n${s.holes.map((h) => `      ${lit(h)},`).join("\n")}\n    ],\n  },`).join("\n")}
};
// </SHAPES>`;
const file = new URL("../viewer/cutterdoor.js", import.meta.url);
const src = readFileSync(file, "utf8");
const re = /\/\/ <SHAPES>[\s\S]*?\/\/ <\/SHAPES>/;
if (re.test(src)) { writeFileSync(file, src.replace(re, block)); console.log("cutterdoor.js updated"); }
else console.log("no <SHAPES> block in cutterdoor.js: add one where the shapes go");

if (process.argv[2]) {
  const svg = Object.entries(built).map(([id, s], k) => {
    const d = [s.outline, ...s.holes].map((p) => "M" + p.map(([x, y]) => `${x} ${-y}`).join("L") + "Z").join("");
    return `<g transform="translate(${50 + k * 100} 50)"><path d="${d}" fill="#f2c14e" fill-rule="evenodd" stroke="#222" stroke-width=".5"/></g>`;
  }).join("");
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Object.keys(built).length * 100} 100" width="${Object.keys(built).length * 380}" height="380" style="background:#fff">${svg}</svg>`);
}
process.exit(0);

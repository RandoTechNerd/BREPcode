// Cookie-cutter kits, as code generators.
//
// Everything here turns an OUTLINE (a set of point loops) into the BREPcode
// for one of the four things people sell: a cutter, a cutter with a stamp and
// a screw-in knob, a stencil sheet, or a rolling stamp. The geometry rules behind
// each are in viewer/recipes/cutterkit.md and #cookiecutter; this is the same
// knowledge in executable form, so the Toolbox button and the AI emit the same
// verified shapes rather than two dialects that drift apart.
//
// PURE. No DOM, no network, no kernel: outline in, source string out. The 2D
// clipper it draws the walls with is handed in (opts.clip). That is
// what makes it testable, and a cutter generator that is not tested is a
// generator that quietly loses an arm off a gingerbread man.

// The numbers the recipe justifies. Exported so a caller can override one
// without re-deriving the set.
export const DEFAULTS = {
  height: 15,        // blade height
  wall: 0.9,         // blade thickness — never below 0.8, see #cookiecutter
  rim: 6,            // the flange you press on: printed on the plate, the blade rising from it
  rimHeight: 2.5,
  round: true,       // the rim's outer edge domed, and a curved fillet from the rim up the blade, for strength
  fillet: 1.6,       // ...that fillet's radius
  size: 70,          // across, in mm
  relief: 1.6,       // how proud stamp detail stands
  face: "lines",     // the stamp's face: "lines" traces the drawing's inner shapes, "filled" raises them whole
  line: 1.2,         // a raised line's width: two extrusion lines, so it prints and presses cleanly
  plate: 3,          // stamp backing plate
  sheet: 1.2,        // stencil sheet thickness
  tolerance: 0.1,    // how far a simplified outline may stray, in mm — see below
  // ---- the choices a cutter designer offers (the Toolbox card's controls) ----
  sharp: false,      // thin the cutting edge: a cleaner cut, a more fragile blade
  edge: 0.45,        // ...to this, one extrusion line wide
  edgeHeight: 2,     // ...over the last 2 mm
  handle: "standard", // the rim you press on: standard | wide | comfort | none
  bars: 0,           // centre bars across the opening: 0, 1 (one bar) or 2 (a cross)
  barWidth: 4,
  inner: false,      // a plain cutter also marks the drawing's inner shapes, with shorter blades
  innerHeight: 12,   // ...this tall, kept under the blade so they mark the dough, not cut it
  mirror: false,     // flip left to right (a stamp presses its picture backwards)
};

// The handles on offer. A cutter is pressed with the flat of the hand, so the
// rim is most of how it feels: standard is the classic 6 mm lip, wide spreads
// the push over more palm for stiff dough, comfort adds a second, narrower
// tier on top so the edge under your hand is stepped rather than square, and
// none leaves the bare blade (for a cutter that nests inside another).
export const HANDLES = [
  { id: "standard", label: "Standard", blurb: "a 6 mm rim" },
  { id: "wide", label: "Wide", blurb: "a 10 mm rim for stiff dough" },
  { id: "comfort", label: "Comfort", blurb: "a stepped rim, easier on the hand" },
  { id: "none", label: "None", blurb: "the bare blade" },
];
export const BARS = [
  { id: 0, label: "Off" },
  { id: 1, label: "One bar" },
  { id: 2, label: "Cross" },
];

// A CUTOUT and IMPRINT LINES, for an outline with nothing drawn inside it.
// The cutout is a second blade, as tall as the outer one, so it cuts a hole
// right through the cookie (a donut, a ring, a window); the lines are short
// blades between the two, as tall as the inner-shape blades, so they press a
// pattern into the dough without cutting it. Everything is one body: the lines
// run into both blades, and with no lines a few ties at the rim's height hold
// the cutout's blade to the outer one, the way centre bars do.
export const CUTOUTS = [
  { id: "none", label: "None" },
  { id: "same", label: "Same shape", blurb: "the outline again, smaller, in the middle" },
  { id: "circle", label: "Circle" },
  { id: "oval", label: "Oval", blurb: "stretched the way the shape is" },
];
export const LINES = [
  { id: "none", label: "None" },
  { id: "rays8", label: "8 rays" },
  { id: "rays12", label: "12 rays" },
  { id: "rays16", label: "16 rays" },
  { id: "rays24", label: "24 rays" },
  { id: "echo", label: "Echo", blurb: "the outline again, just inside, pressed in" },
];
const rayCount = (lines) => (/^rays(\d+)$/.exec(String(lines)) ? +/^rays(\d+)$/.exec(String(lines))[1] : 0);

// Where the cutout goes and what shape it is, from the biggest outline. Pure
// (no clipper), so the panel's pictures place it where the kit does: the
// middle is the outline's centroid, or the middle of its box when the
// centroid falls outside it (a crescent). k is the cutout's size as a share
// of the shape (0.15 to 0.7).
export function cutoutPlan(loops, { cutout = "none", cutoutSize = 0.35 } = {}, kk = null) {
  if (!cutout || cutout === "none") return null;
  const solid = (loops || []).map((l) => (Array.isArray(l) ? l : l.hole ? null : l.points)).filter((p) => p && p.length >= 3);
  if (!solid.length) return null;
  const P = solid.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a));
  let cx = 0, cy = 0, a2 = 0;
  for (let i = 0, n = P.length; i < n; i++) {
    const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % n], c = x0 * y1 - x1 * y0;
    a2 += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  const b = boxOf([P]);
  let at = a2 ? [cx / (3 * a2), cy / (3 * a2)] : [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2];
  if (!inside(at, P)) at = [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2];
  const k = kk ?? Math.max(0.15, Math.min(0.7, +cutoutSize || 0.35));
  const ring = (rx, ry, n = 72) => Array.from({ length: n }, (_, i) => [num(at[0] + rx * Math.cos((i / n) * 2 * Math.PI)), num(at[1] + ry * Math.sin((i / n) * 2 * Math.PI))]);
  let loop;
  if (cutout === "circle") loop = ring((k * Math.min(b.w, b.h)) / 2, (k * Math.min(b.w, b.h)) / 2);
  else if (cutout === "oval") loop = ring((k * b.w) / 2, (k * b.h) / 2);
  else {
    loop = P.map(([x, y]) => [num(at[0] + (x - at[0]) * k), num(at[1] + (y - at[1]) * k)]);
    if (area(loop) < 0) loop.reverse();
  }
  return { at, loop, k, outer: P };
}

// The imprint lines as plain segments, for the pictures: n rays from the
// middle, each from where it leaves the cutout (or a little hub) to where it
// first meets the outline. The kit does the same with the clipper.
export function linePlan(outer, plan, lines, at = null) {
  const n = rayCount(lines);
  const c = plan?.at || at;
  if (!n || !c || !outer?.length) return [];
  const hit = (poly, dx, dy, from) => {
    let best = Infinity;
    for (let i = 0, m = poly.length; i < m; i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % m];
      const ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-12) continue;
      const t = ((x1 - c[0]) * ey - (y1 - c[1]) * ex) / den, u = ((x1 - c[0]) * dy - (y1 - c[1]) * dx) / den;
      if (t > from && u >= 0 && u <= 1 && t < best) best = t;
    }
    return best;
  };
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    const t0 = plan ? hit(plan.loop, dx, dy, 0) : 4.5;
    const t1 = hit(outer, dx, dy, Number.isFinite(t0) ? t0 : 0);
    if (Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0 + 1) out.push([[c[0] + dx * t0, c[1] + dy * t0], [c[0] + dx * t1, c[1] + dy * t1]]);
  }
  return out;
}

// Left to right, as in a mirror. The points are reversed as well so each loop
// still winds the way it did: a mirrored outline with its winding flipped
// turns holes into solids in anything that reads the winding.
export function mirrorLoops(loops) {
  return loops.map((l) => ({ ...l, points: l.points.map(([x, y]) => [x === 0 ? 0 : -x, y]).reverse() }));
}

const num = (n) => {
  const v = +n;
  if (!Number.isFinite(v)) throw new Error(`cutter: ${n} is not a number`);
  return +v.toFixed(3);
};

// A loop -> a points literal. Kept on one line per loop so the
// generated source stays readable when someone opens it to change a number.
export function loopLiteral(points) {
  if (!Array.isArray(points) || points.length < 3) {
    throw new Error("cutter: an outline loop needs at least 3 points");
  }
  return "[" + points.map(([x, y]) => `[${num(x)},${num(y)}]`).join(",") + "]";
}

// ------------------------------------------------------------- simplify
//
// Traced artwork arrives far denser than a cookie cutter can use. A detailed
// icon comes out around 1,400 points — 569 on the outline alone, which at
// 80 mm is a point every half-millimetre. A 0.4 mm nozzle cannot print that
// detail, but offset() still has to compute it, and the blade it produces is a
// mesh of thousands of triangles describing bumps nobody can see. Measured on
// a gingerbread man: the un-simplified version had not finished translating
// after ninety seconds.
//
// So the points are thinned before they reach the generator. The tolerance is
// in millimetres of the finished part, which is the units a person can reason
// about: 0.1 mm is a quarter of a nozzle width, so nothing is lost that could
// have been printed, and curves keep enough points to look round on the plate.

// Ramer–Douglas–Peucker. Iterative, not recursive: an outline can be thousands
// of points long and a recursive version blows the stack on the pathological
// case where every point is kept.
function rdp(pts, tol) {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  const tol2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b - a < 2) continue;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let far = -1, worst = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      // squared distance from the point to the segment, not to the line: a
      // degenerate segment (a === b, which closed loops produce) would divide
      // by zero and drop everything between them.
      let d2;
      if (len2 === 0) { const ex = px - ax, ey = py - ay; d2 = ex * ex + ey * ey; }
      else {
        let t = ((px - ax) * dx + (py - ay) * dy) / len2;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = px - (ax + t * dx), ey = py - (ay + t * dy);
        d2 = ex * ex + ey * ey;
      }
      if (d2 > worst) { worst = d2; far = i; }
    }
    if (far > 0 && worst > tol2) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

export function simplifyLoops(loops, tol = 0.25) {
  if (!(+tol > 0)) return loops;
  return loops.map((l) => {
    // A closed loop has no natural endpoints for RDP to anchor on, and picking
    // point 0 arbitrarily can flatten a corner that happens to sit there. Split
    // it at its two most distant points and simplify each half, so both anchors
    // are real features of the shape.
    const p = l.points;
    if (p.length < 8) return l;
    let far = 1, best = -1;
    for (let i = 1; i < p.length; i++) {
      const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2;
      if (d > best) { best = d; far = i; }
    }
    // The second half runs from the far anchor back round to point 0 — note
    // the p[0] appended to it. Without that the closing segment, from the last
    // point back to the first, is never examined and the last point is dropped
    // whatever it is. On a traced gingerbread man that put a 6 mm notch in the
    // outline at every tolerance, which is a wrong shape, not a coarse one.
    const a = rdp(p.slice(0, far + 1), tol);
    const b = rdp([...p.slice(far), p[0]], tol);
    const out = a.concat(b.slice(1, -1));
    // Never hand back something that has stopped being a shape. If a loop is
    // small enough that the tolerance eats it, keep it as it was and let the
    // build be slow rather than wrong.
    return out.length >= 3 ? { ...l, points: out } : l;
  });
}

// Name the loops so the generated code reads like something a person wrote.
// Simplification happens HERE because all four generators come through it, so
// a fifth one added later gets it without anyone remembering.
// The same outline twice is one cutter, built twice. Two-tone icons draw their
// shape once per tone, and each copy is its own blade, rim and set of cuts: a
// traced dinosaur took 31 s with its outline doubled and 6 s without.
export function dedupeLoops(loops) {
  const same = (a, b) => a.hole === b.hole && a.points.length === b.points.length
    && a.points.every(([x, y], i) => Math.abs(x - b.points[i][0]) < 0.05 && Math.abs(y - b.points[i][1]) < 0.05);
  const out = [];
  for (const l of loops) if (!out.some((k) => same(k, l))) out.push(l);
  return out;
}

// ------------------------------------------------------------ the 2D work
//
// The kits are written as BREPcode, so the code opens in the Browser and Design
// mode like any other model. BREPcode has no 2D offset, so the widths (the
// blade wall, the rim) are worked out HERE, with a real polygon clipper
// (`clip`, viewer/cutteroutline.js kitClip), and written into the outlines. A
// clipper resolves what a hand-rolled offset cannot: where an outline turns in
// more tightly than the offset (the notches of a tree, the gap between a fish's
// tail and its body) the shifted edges cross, and the blade came out as slabs
// that did not meet. The heights stay numbers in the code.

const area = (p) => {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i++) { const u = p[i], v = p[(i + 1) % n]; a += u[0] * v[1] - v[0] * u[1]; }
  return a / 2;
};
const fmt = (pts) => loopLiteral(pts);
const solidsOf = (polys) => polys.filter((p) => area(p) > 0);
const holesOf = (polys) => polys.filter((p) => area(p) < 0);
const boxOf = (polys) => {
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  for (const p of polys) for (const [x, y] of p) { lo = [Math.min(lo[0], x), Math.min(lo[1], y)]; hi = [Math.max(hi[0], x), Math.max(hi[1], y)]; }
  return { lo, hi, w: hi[0] - lo[0], h: hi[1] - lo[1] };
};
const moved = (polys, dx, dy = 0) => polys.map((p) => p.map(([x, y]) => [num(x + dx), num(y + dy)]));
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function needClip(clip) {
  if (!clip || typeof clip.offset !== "function") {
    throw new Error("cutter: the kit needs the 2D clipper (cutteroutline.js kitClip) to draw its walls");
  }
  return clip;
}

// The outline as it goes into the kit: duplicates gone, thinned to what a
// nozzle can print, the solid loops (the shape) and the hole loops (a stamp's
// raised detail) apart.
function prepare(loops0, tol) {
  const loops = dedupeLoops(loops0);
  const src = tol === 0 ? loops : simplifyLoops(loops, tol ?? DEFAULTS.tolerance);
  for (const l of src) loopLiteral(l.points);         // throws on a 2-point loop or a NaN
  const solid = src.filter((l) => !l.hole).map((l) => (area(l.points) > 0 ? l.points : l.points.slice().reverse()));
  const holes = src.filter((l) => l.hole).map((l) => (area(l.points) > 0 ? l.points : l.points.slice().reverse()));
  if (!solid.length) throw new Error("cutter: that outline has no filled shape to cut around");
  return { solid, holes };
}

// The drawing's inner shapes: its holes, and any island standing in a hole.
const innerShapes = ({ solid, holes }) => [...holes, ...solid.filter((p, i) => solid.some((o, j) => j !== i && inside(p[0], o)))];
// each shape traced w either side on its own: grown together, a mouth would swallow the tongue in it
const traced = (clip, shapes, w) => clip.offset(shapes.flatMap((p) => clip.subtract(clip.offset([p], w), clip.offset([p], -w))), 0);

// One flat piece of a kit, as code: the solid loops extruded h mm from z, the
// holes cut through them. Each region gets its own pair of names, so the code
// reads as a list of outlines and the calls that stand them up.
function regionCode(name, polys, comment) {
  const solids = solidsOf(polys), holes = holesOf(polys);
  if (!solids.length) return null;
  const lines = [`// ${comment}`];
  lines.push(`const ${name} = [\n${solids.map((p) => `  ${fmt(p)},`).join("\n")}\n];`);
  lines.push(`const ${name}Holes = [${holes.length ? `\n${holes.map((p) => `  ${fmt(p)},`).join("\n")}\n` : ""}];`);
  return lines.join("\n");
}
const SLAB = `// a flat piece: the outlines stood up h mm from z, the holes cut through
const slab = (outlines, holes, h, z = 0) => {
  const solid = union(...outlines.map((p) => linearExtrude({ h }, polygon(p))));
  const cut = holes.length ? difference(solid, ...holes.map((p) => translate([0, 0, -1], linearExtrude({ h: h + 2 }, polygon(p))))) : solid;
  return z ? translate([0, 0, z], cut) : cut;
};`;

// Opened up the cutter, the layers it is made of: blade, sharp edge, rim,
// comfort tier, bars. Every region is worked out together for all the pieces,
// so two pieces close together share one rim rather than one's rim covering
// the other's opening.
function cutterRegions(clip, solid, o, inner = []) {
  const half = o.wall / 2;
  const out = clip.offset(solid, half), inn = clip.offset(solid, -half);
  const regions = [];
  regions.push({ key: "blade", polys: clip.subtract(out, inn), h: o.sharp ? "H - EDGE_H" : "H", z: 0,
    comment: `the blade: the outline grown and shrunk by half the ${o.wall} mm wall` });
  if (o.sharp) {
    regions.push({ key: "edge", polys: clip.subtract(clip.offset(solid, Math.min(o.edge, o.wall) - half), inn), h: "EDGE_H + 0.4", z: "H - EDGE_H - 0.4",
      comment: `the cutting edge: the last ${o.edgeHeight} mm of blade, one ${Math.min(o.edge, o.wall)} mm line wide, thinned from the outside` });
  }
  if (inner.length) {
    regions.push({ key: "inner", polys: clip.intersect(traced(clip, inner, half), inn), h: "INNER_H", z: 0,
      comment: "the inner blades: every inner shape traced, shorter than the blade, so they mark the dough without cutting it" });
    // each inner blade tied to the outer one at the rim's height, where it
    // is nearest, so nothing stands loose on the plate
    const outer = solid.filter((p, i) => !solid.some((q, j) => j !== i && inside(p[0], q)));
    const ties = inner.map((p) => tieStrip(p, outer, o.barWidth / 2));
    regions.push({ key: "ties", polys: clip.intersect(clip.offset(ties, 0), out), h: "RIM_H", z: 0,
      comment: "ties holding each inner blade to the outer blade, at the rim's height" });
  }
  if (o.handle !== "none") {
    // ends INSIDE the blade's wall, not flush with its inner face: one body, not two touching
    const rimRing = (inset) => clip.subtract(clip.offset(solid, o.rim - inset, true), solid);
    if (!o.round) {
      regions.push({ key: "rim", polys: rimRing(0), h: "RIM_H", z: 0,
        comment: `the rim you press on: ${o.rim} mm round the outline, corners rounded; it lies on the plate` });
    } else {
      // The rim's outer edge domed, and a curved fillet from the rim up the
      // outside of the blade to stiffen the joint where a blade snaps. The kit
      // is built from flat slabs (BREPcode has no loft), so both curves are
      // stepped at STEP mm, about one print layer: the printer lays them down
      // in steps that size anyway, so they print as the curves they stand for.
      // Every step is sunk 0.05 into the one under it, so the stack is one body.
      const STEP = 0.25;
      const R = Math.min(o.rimHeight * 0.6, o.rim * 0.4);                // the dome's radius
      const z0 = o.rimHeight - R;
      regions.push({ key: "rim", polys: rimRing(0), h: `RIM_H - ${num(R)}`, z: 0,
        comment: `the rim you press on: ${o.rim} mm round the outline, corners rounded; it lies on the plate, its outer edge domed above` });
      const n = Math.max(2, Math.round(R / STEP));
      for (let k = 0; k < n; k++) {
        const za = (k / n) * R, zb = ((k + 1) / n) * R, zm = (za + zb) / 2;
        const inset = +(R - Math.sqrt(Math.max(0, R * R - zm * zm))).toFixed(2);
        regions.push({ key: `dome${k + 1}`, polys: rimRing(inset), h: num(zb - za + 0.05), z: `RIM_H - ${num(R - za + 0.05)}`,
          comment: `the domed edge, step ${k + 1} of ${n}: ${inset} mm in from the outside` });
      }
      const F = Math.min(o.fillet, Math.max(0.6, o.rim - R - 0.5));       // the fillet's radius
      const f = (z) => F - Math.sqrt(Math.max(0, F * F - (F - z) * (F - z)));
      for (let k = 0; k * STEP < F; k++) {
        const w = +f((k + 0.5) * STEP).toFixed(2);
        if (w < 0.12) break;
        regions.push({ key: `fillet${k + 1}`, polys: clip.subtract(clip.offset(solid, half + w, true), inn),
          h: num(STEP + 0.05), z: k ? `RIM_H + ${num(k * STEP - 0.05)}` : "RIM_H - 0.05",
          comment: `the fillet up the blade, step ${k + 1}: ${w} mm out from the blade` });
      }
    }
    if (o.handle === "comfort") {
      regions.push({ key: "comfort", polys: clip.subtract(clip.offset(solid, o.rim * 0.55, true), solid), h: "RIM_H * 0.6 + 0.4", z: "RIM_H - 0.4",
        comment: "the comfort step on the rim, sunk 0.4 into it" });
    }
  }
  // the cutout: a second full-height blade, the plan shrunk until there is
  // at least 4 mm of dough between it and the outer blade
  let hole = null;
  const plan = cutoutPlan(solid, o);
  if (plan) {
    for (let k = plan.k, tries = 0; tries < 12; tries++, k *= 0.88) {
      const C = cutoutPlan(solid, o, k).loop;
      if (!solidsOf(clip.subtract(clip.offset([C], half + 4, true), inn)).some((p) => Math.abs(area(p)) > 0.05)) { hole = { C, k, at: plan.at }; break; }
    }
  }
  if (hole) {
    const Cout = clip.offset([hole.C], half), Cin = clip.offset([hole.C], -half);
    regions.push({ key: "cutout", polys: clip.subtract(Cout, Cin), h: o.sharp ? "H - EDGE_H" : "H", z: 0,
      comment: `the cutout's blade: as tall as the outer one, so it cuts a hole through the cookie (${Math.round(hole.k * 100)} % of the shape)` });
    if (o.sharp) {
      regions.push({ key: "cutoutEdge", polys: clip.subtract(Cout, clip.offset([hole.C], half - Math.min(o.edge, o.wall))), h: "EDGE_H + 0.4", z: "H - EDGE_H - 0.4",
        comment: "the cutout's cutting edge, thinned from the hole's side so the cookie's edge stays straight" });
    }
  }
  // the imprint lines: rays from the cutout (or a little hub) out to the
  // blade, or an echo of the outline just inside it; each runs 0.3 into the
  // blades it meets, so the whole cutter is one body
  const band = clip.offset(solid, -half + 0.3);
  const away = hole ? clip.offset([hole.C], half - 0.3) : null;
  const centre = hole?.at || plan?.at || cutoutPlan(solid, { cutout: "circle" })?.at;
  const strip = (a, len, w0) => {
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy * w0, ny = dx * w0;
    return [[centre[0] + nx, centre[1] + ny], [centre[0] - nx, centre[1] - ny], [centre[0] - nx + dx * len, centre[1] - ny + dy * len], [centre[0] + nx + dx * len, centre[1] + ny + dy * len]].map(([x, y]) => [num(x), num(y)]);
  };
  const bb = boxOf(solid), far = Math.hypot(bb.w, bb.h) * 1.2;
  const nRays = rayCount(o.lines);
  if (nRays && centre) {
    let polys = clip.intersect(clip.offset(Array.from({ length: nRays }, (_, i) => strip(((i + 0.5) / nRays) * 2 * Math.PI, far, half)), 0), band);
    let what = `${nRays} rays from the cutout out to the blade`;
    if (away) polys = clip.subtract(polys, away);
    else {
      // no cutout: the rays meet a little ring in the middle rather than a knot
      const hub = Array.from({ length: 48 }, (_, i) => [num(centre[0] + 4.5 * Math.cos((i / 48) * 2 * Math.PI)), num(centre[1] + 4.5 * Math.sin((i / 48) * 2 * Math.PI))]);
      polys = clip.offset([...clip.subtract(polys, clip.offset([hub], -half)), ...clip.subtract(clip.offset([hub], half), clip.offset([hub], -half))], 0);
      what = `${nRays} rays from a little ring in the middle out to the blade`;
    }
    regions.push({ key: "lines", polys, h: "LINES_H", z: 0, comment: `the imprint lines: ${what}, shorter than the blade, so they press without cutting` });
  } else if (o.lines === "echo") {
    const inset = 4;
    const ring = clip.subtract(clip.offset(solid, -inset + half), clip.offset(solid, -inset - half));
    const spokes = clip.intersect(clip.offset([0, 1, 2, 3].map((i) => strip((i / 4) * 2 * Math.PI + Math.PI / 4, far, half)), 0), clip.subtract(band, clip.offset(solid, -inset - half + 0.3)));
    let polys = clip.offset([...ring, ...spokes], 0);
    if (away) polys = clip.subtract(polys, away);
    regions.push({ key: "lines", polys, h: "LINES_H", z: 0, comment: `the imprint line: the outline again, ${inset} mm inside, tied to the blade at four points` });
  }
  // a cutout with nothing else joining it to the outer blade: three ties at the rim's height
  if (hole && !(nRays && centre)) {
    const ties = clip.intersect(clip.offset([0, 1, 2].map((i) => strip((i / 3) * 2 * Math.PI + Math.PI / 2, far, o.barWidth / 2)), 0), clip.subtract(band, away));
    regions.push({ key: "cutoutTies", polys: ties, h: "RIM_H", z: 0, comment: "ties holding the cutout's blade to the outer one, at the rim's height" });
  }
  if (o.bars > 0) {
    const b = boxOf(solid), w = o.barWidth / 2, pad = 2;
    const cy = (b.lo[1] + b.hi[1]) / 2, cx = (b.lo[0] + b.hi[0]) / 2;
    const strips = [rect(b.lo[0] - pad, cy - w, b.hi[0] + pad, cy + w)];
    if (o.bars > 1) strips.push(rect(cx - w, b.lo[1] - pad, cx + w, b.hi[1] + pad));
    const across = clip.intersect(clip.offset(strips, 0), out);
    regions.push({ key: "bars", polys: hole ? clip.subtract(across, clip.offset([hole.C], -half)) : across, h: "RIM_H", z: 0,
      comment: o.bars > 1 ? "centre bars, a cross over the opening at the rim's height" : "a centre bar across the opening at the rim's height" });
  }
  return regions.filter((r) => solidsOf(r.polys).length);
}

// A strip w either side of the shortest line from shape p to the outline,
// run a little past both ends so it buries itself in both blades.
function tieStrip(p, outer, w) {
  let best = null;
  for (const q of outer) for (const b of q) for (const a of p) {
    const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
    if (!best || d < best.d) best = { d, a, b };
  }
  const { a, b } = best, len = Math.sqrt(best.d) || 1;
  const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy * w, ny = ux * w, k = w + 1;
  const A = [a[0] - ux * k, a[1] - uy * k], B = [b[0] + ux * k, b[1] + uy * k];
  return [[A[0] + nx, A[1] + ny], [A[0] - nx, A[1] - ny], [B[0] - nx, B[1] - ny], [B[0] + nx, B[1] + ny]].map(([x, y]) => [num(x), num(y)]);
}

function normalise(opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  o.wall = Math.max(0.8, +o.wall || DEFAULTS.wall);        // never under the nozzle floor, whatever a dial says
  o.height = Math.max(6, +o.height || DEFAULTS.height);
  if (!HANDLES.some((h) => h.id === o.handle)) o.handle = DEFAULTS.handle;
  if (o.handle === "wide" && !("rim" in opts)) o.rim = 10;
  o.bars = [0, 1, 2].includes(+o.bars) ? +o.bars : 0;
  o.inner = !!o.inner;
  o.innerHeight = Math.max(o.rimHeight + 1, Math.min(o.height - 1, +o.innerHeight || o.height - 3));
  if (!CUTOUTS.some((c) => c.id === o.cutout)) o.cutout = "none";
  if (!LINES.some((l) => l.id === o.lines)) o.lines = "none";
  o.cutoutSize = Math.max(0.15, Math.min(0.7, +o.cutoutSize || 0.35));
  return o;
}

const heights = (o) => `const H = ${num(o.height)};        // blade height
const RIM_H = ${num(o.rimHeight)};    // rim thickness${o.inner ? `\nconst INNER_H = ${num(o.innerHeight)};   // the inner blades: under H, so they mark the dough rather than cut it` : ""}${o.sharp ? `\nconst EDGE_H = ${num(o.edgeHeight)};   // the thinned cutting edge, the last of the blade` : ""}${o.lines !== "none" ? `\nconst LINES_H = ${num(o.innerHeight)};   // the imprint lines: under H, so they press a pattern rather than cut` : ""}`;

const TURNED = `// It prints as it stands: rim on the plate, blade up, no supports. You turn it
// over to cut, so it is drawn MIRRORED here and the cookie comes out the way
// round it was picked.`;

function cutterBody(clip, solid, o, prefix = "", inner = []) {
  const regions = cutterRegions(clip, solid, o, inner);
  const code = regions.map((r) => regionCode(`${prefix}${r.key}`, r.polys, r.comment)).filter(Boolean);
  const calls = regions.map((r) => `slab(${prefix}${r.key}, ${prefix}${r.key}Holes, ${r.h}${r.z ? `, ${r.z}` : ""})`);
  return { code: code.join("\n\n"), calls };
}

// ---------------------------------------------------------------- 1. cutter
export function cutterScad(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = normalise(opts);
  const shape = prepare(o.mirror ? loops : mirrorLoops(loops), opts.tolerance);
  const { solid } = shape;
  const inner = o.inner ? innerShapes(shape) : [];
  if (!inner.length) o.inner = false;
  const body = cutterBody(clip, solid, o, "", inner);
  const b = boxOf(solid);
  return `// Cookie cutter${opts.label ? `: ${opts.label}` : ""}, ${Math.round(Math.max(b.w, b.h))} mm across
${TURNED}
// The wall (${num(o.wall)} mm) and the rim (${num(o.rim)} mm) are drawn into the outlines
// below; the heights are numbers to change. Toolbox › Cookie cutter makes another.
${heights(o)}

${body.code}

${SLAB}

return union(
${body.calls.map((c) => `  ${c},`).join("\n")}
);
`;
}

// ------------------------------------------------- 2. cutter + stamp + knob
//
// The knob SCREWS in: a coarse 12 mm thread (2.5 mm pitch, 0.5 mm play) that
// prints standing up on both parts, which a quarter-turn bayonet's lugs and
// slots did not do cleanly. The stamp prints FACE DOWN: the detail is the first
// layers, so the face that meets the dough is the crispest surface on it, and
// the boss for the knob rises from its back. Printed face down and used face
// down it is the right way round as drawn; the cutter, turned over to use, is
// drawn mirrored so the two fit together.
const THREAD = { d: 12, pitch: 2.5, fit: 0.5 };
// The screws on offer, fattest first. A narrow stamp (a thin gear, a
// snowflake's arms) has no room for the 12 mm screw's boss: hung over the
// plate's edge it is a post standing on nothing. So the kit takes the
// fattest screw whose boss fits, and a skinnier screw still goes in. r is the
// boss's radius: the roomy one first, then a thinner wall round the same
// thread. The play shrinks with the thread, so a fine thread keeps its teeth.
export const THREADS = [
  { d: 12, pitch: 2.5, fit: 0.5, r: [11, 8.5] },
  { d: 10, pitch: 2, fit: 0.45, r: [7.4] },
  { d: 8, pitch: 1.75, fit: 0.4, r: [6.2] },
  { d: 6, pitch: 1.5, fit: 0.35, r: [5] },
  { d: 5, pitch: 1.25, fit: 0.3, r: [4.2] },
];

// What the stamp's face presses into the cookie. "lines" and "filled" are the
// drawing's inner shapes (traced as lines, or raised whole); "outline" is the
// shape's own outline, one raised line just inside the edge, for a cookie
// with a border; "solid" is the whole face flat, pressing the cookie evenly
// (and with text on it, the letters are sunk into that face instead).
export const FACES = [
  { id: "lines", label: "Inner lines", blurb: "the drawing's inner shapes, as raised lines" },
  { id: "filled", label: "Inner shapes", blurb: "the drawing's inner shapes, raised whole" },
  { id: "outline", label: "Outline", blurb: "just the shape's outline, a line inside the edge" },
  { id: "solid", label: "Solid", blurb: "the whole face flat, pressing evenly" },
];

const polyArea = (p) => Math.abs(area(p));
// Text (glyph loops in any units, centred on 0, holes wound either way) put
// inside the biggest piece of the plate: as wide as fits, never taller than
// half of it, kept 1.5 mm off the edge so the letters stand on the plate.
function fitText(clip, letters, plate) {
  const pieces = solidsOf(plate).sort((a, b) => polyArea(b) - polyArea(a));
  if (!pieces.length || !letters?.length) return [];
  const big = pieces[0];
  const room = clip.offset([big], -1.5);
  if (!solidsOf(room).length) return [];
  const pb = boxOf([big]), tb = boxOf(letters);
  if (!(tb.w > 0 && tb.h > 0)) return [];
  const spot = bossSpot(clip, [big], 6).at;
  const tcx = (tb.lo[0] + tb.hi[0]) / 2, tcy = (tb.lo[1] + tb.hi[1]) / 2;
  let k = Math.min((pb.w * 0.84) / tb.w, (pb.h * 0.45) / tb.h);
  // nesting decides solid or counter, whatever winding the font used
  const wound = letters.map((p) => {
    const depth = letters.reduce((n, q) => (q !== p && inside(p[0], q) ? n + 1 : n), 0);
    return (area(p) > 0) === (depth % 2 === 0) ? p : p.slice().reverse();
  });
  for (let tries = 0; tries < 14; tries++, k *= 0.88) {
    for (const at of [spot, [(pb.lo[0] + pb.hi[0]) / 2, (pb.lo[1] + pb.hi[1]) / 2]]) {
      const placed = clip.offset(wound.map((p) => p.map(([x, y]) => [num(at[0] + (x - tcx) * k), num(at[1] + (y - tcy) * k)])), 0);
      if (solidsOf(placed).length && !solidsOf(clip.subtract(placed, room)).some((p) => polyArea(p) > 0.05)) return placed;
    }
  }
  return [];
}

// The stamp's face as 2D regions, in the stamp's own frame (the cookie's,
// seen from above): the plate, and the detail raised on it. Shared by the
// stamp kit and the panel's picture of the cookie, so what is drawn there is
// what is printed.
export function stampFace(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = normalise({ ...opts, bars: 0, inner: false });
  const forStamp = prepare(o.mirror ? mirrorLoops(loops) : loops, opts.tolerance);
  return faceRegions(clip, forStamp, o);
}

function faceRegions(clip, forStamp, o) {
  // the plate clears the blade's inside face by 0.5
  const plate = clip.offset(forStamp.solid, -(o.wall / 2 + 0.5));
  const ring = clip.subtract(clip.offset(forStamp.solid, -4), clip.offset(forStamp.solid, -5.2));
  // the drawing's inner shapes: its holes, and any island standing in a hole
  const inner = innerShapes(forStamp);
  const face = FACES.some((f) => f.id === o.face) ? o.face : "lines";
  const w = Math.max(0.8, +o.line || DEFAULTS.line) / 2;
  let detail, comment;
  if (face === "solid") {
    detail = plate;
    comment = "the whole face, flat: it presses the cookie evenly";
  } else if (face === "outline") {
    detail = clip.subtract(clip.offset(plate, -1.5), clip.offset(plate, -1.5 - 2 * w));
    comment = `the shape's outline, one ${num(2 * w)} mm line just inside the edge`;
  } else {
    const lines = face !== "filled";
    const got = !inner.length ? [] : lines ? clip.intersect(traced(clip, inner, w), plate) : clip.intersect(clip.offset(forStamp.holes, 0), plate);
    detail = solidsOf(got).length ? got : ring;
    comment = !solidsOf(got).length ? "no detail in this outline: a ring reads well on its own"
      : lines ? `the raised lines that press into the dough: every inner shape traced ${num(2 * w)} mm wide`
      : "the raised detail that presses into the dough";
  }
  const letters = o.text?.length ? fitText(clip, o.text, plate) : [];
  if (letters.length) {
    if (face === "solid") { detail = clip.subtract(detail, letters); comment += `, with "${o.textLabel || "the text"}" sunk into it`; }
    else {
      // the letters stand clear of the lines under them, so each reads
      detail = clip.offset([...clip.subtract(detail, clip.offset(letters, 1.2)), ...letters], 0);
      comment += `, and "${o.textLabel || "the text"}" in raised letters`;
    }
  }
  return { plate, detail, comment, letters, pieces: solidsOf(plate).sort((a, b) => polyArea(b) - polyArea(a)) };
}

// LIFT CONNECTOR. A stamp for a cutter of separate pieces (two cherries, a
// word) comes out as separate plates, one for each opening, and only one of
// them can carry the knob. So the pieces are joined ABOVE the cutter: a post
// stands up from each plate, taller than the blade, through its opening, and
// a flat bridge lies across the post tops, clear of the rim. The knob screws
// down through the bridge into the biggest piece's post and clamps the lot;
// the other posts' pegs sit in holes in the bridge. Every part prints flat:
// the plates face down with their posts standing up, the bridge as a plank.
function liftParts(clip, pieces, o, boss) {
  const posts = pieces.map((p, i) => {
    if (i === 0) return { at: boss.at, r: boss.r, main: true };
    const b = bossSpot(clip, [p], 4);
    return { at: b.at, r: Math.max(2.2, b.r), main: false };
  });
  // the bridge's bars: the shortest set of straight runs joining every post
  const bars = [], joined = [0];
  while (joined.length < posts.length) {
    let best = null;
    for (const i of joined) for (let j = 0; j < posts.length; j++) {
      if (joined.includes(j)) continue;
      const d = Math.hypot(posts[i].at[0] - posts[j].at[0], posts[i].at[1] - posts[j].at[1]);
      if (!best || d < best.d) best = { d, i, j };
    }
    joined.push(best.j);
    bars.push([best.i, best.j]);
  }
  const BAR = 4;                                       // half the bar's width
  const strips = bars.map(([i, j]) => {
    const [ax, ay] = posts[i].at, [bx, by] = posts[j].at, L = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / L) * BAR, ny = ((bx - ax) / L) * BAR;
    return [[ax + nx, ay + ny], [ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny]].map(([x, y]) => [num(x), num(y)]);
  });
  const circle = ([cx, cy], r, n = 36) => Array.from({ length: n }, (_, i) => [num(cx + r * Math.cos((i / n) * 2 * Math.PI)), num(cy + r * Math.sin((i / n) * 2 * Math.PI))]);
  const pads = posts.map((p) => circle(p.at, p.r + 3));
  const pegR = (p) => Math.max(1.4, p.r * 0.55);
  const holes = posts.map((p) => circle(p.at, p.main ? boss.thread.d / 2 + 0.6 : pegR(p) + 0.2, 32));
  const bridge = clip.subtract(clip.offset([...strips, ...pads], 0), holes);
  return { posts, bridge, pegR };
}

// Where a disc of radius r fits wholly on the plate: the middle of the widest
// part of the room left once the plate is shrunk by r (a crescent's centre is
// not on it), or null when there is no such room.
function spotFor(clip, plate, r) {
  const room = clip.offset(plate, -r);
  const big = solidsOf(room).sort((a, b) => area(b) - area(a))[0];
  if (!big) return null;
  let cx = 0, cy = 0, a = 0;
  for (let i = 0, n = big.length; i < n; i++) {
    const [x0, y0] = big[i], [x1, y1] = big[(i + 1) % n], k = x0 * y1 - x1 * y0;
    a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
  }
  const c = a ? [cx / (3 * a), cy / (3 * a)] : big[0];
  return inside(c, big) ? c : big[0];
}
function bossSpot(clip, plate, r) {
  for (const rr of [r, r * 0.75, r * 0.55]) {
    const at = spotFor(clip, plate, rr);
    if (at) return { at, r: rr };
  }
  const b = boxOf(plate);
  return { at: [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2], r: r * 0.55 };
}
// The knob's boss and screw: the fattest screw whose boss fits on the plate.
// Nothing fits at all: the skinniest, at the widest spot there is (tight).
export function fitBoss(clip, plate) {
  for (const t of THREADS) for (const r of t.r) {
    const at = spotFor(clip, plate, r);
    if (at) return { at, r, thread: t, tight: false };
  }
  const t = THREADS[THREADS.length - 1];
  return { at: bossSpot(clip, plate, t.r[0]).at, r: t.r[0], thread: t, tight: true };
}

export function stampScad(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = normalise({ ...opts, bars: 0, inner: false, cutout: "none", lines: "none" });   // a stamp drops through the opening: nothing across it
  const forCutter = prepare(o.mirror ? loops : mirrorLoops(loops), opts.tolerance);
  const forStamp = prepare(o.mirror ? mirrorLoops(loops) : loops, opts.tolerance);
  const body = cutterBody(clip, forCutter.solid, o);
  const b = boxOf(clip.offset(forCutter.solid, o.handle === "none" ? o.wall : o.rim, true));
  const stampX = num(b.hi[0] + 12 - boxOf(forStamp.solid).lo[0]);
  const f = faceRegions(clip, forStamp, o);
  const { plate, detail } = f;
  const detailCode = solidsOf(detail).length ? regionCode("stampDetail", detail, f.comment) : null;
  const sb = boxOf(plate);
  // separate pieces: a lift bridge joins them above the blade (liftParts)
  const multi = f.pieces.length > 1 && o.lift !== false;
  // the screw the plate has room for: on the biggest piece when there are several
  const boss = fitBoss(clip, multi ? [f.pieces[0]] : plate);
  const TH = boss.thread;
  const lift = multi ? liftParts(clip, f.pieces, o, boss) : null;
  const knobX = num(stampX + sb.hi[0] + 24);
  const at = (p) => `${num(p[0])}, ${num(p[1])}`;
  const bridgeB = lift && boxOf(solidsOf(lift.bridge));
  const bridgeX = lift ? num(knobX + 20 - bridgeB.lo[0]) : 0;
  const n = lift ? 4 : 3;
  const word = ["", "", "", "three", "four"][n];
  const minor = lift ? lift.posts.slice(1) : [];
  return `// Cutter + stamp + knob${lift ? " + lift bridge" : ""}${opts.label ? `: ${opts.label}` : ""}: ${word} parts, each printed flat
${TURNED}
// The stamp prints FACE DOWN (its detail is the first layers, the crispest
// face on it) and the knob SCREWS into the boss on its back: a coarse ${TH.d} mm
// thread, ${TH.pitch} mm pitch, ${num(TH.fit / 2)} mm clear all round so a printed thread turns.${lift ? `
// This shape is ${f.pieces.length} separate pieces, so the stamp is too. A post stands
// up from each piece, taller than the blade, and the bridge lies across the
// post tops, clear of the cutter's rim: the knob screws down through it into
// the biggest piece and holds it all together, the other posts' pegs sit in
// its holes. Push the stamp in from the rim side and the pieces press as one.` : ""}
${heights(o)}
const PLATE = ${num(o.plate)};     // stamp backing
const RELIEF = ${num(Math.min(6, Math.max(0.6, +o.relief || DEFAULTS.relief)))};   // how proud the detail stands: 1.2-1.8 presses well, more for thick dough${lift ? `
const LIFT = H + 3;      // the bridge's underside, from the stamp's face: clear of the rim when the face meets the dough
const BRIDGE_T = 4;      // the bridge's thickness` : ""}
const BOSS_R = ${num(boss.r)}; const BOSS_H = ${lift ? "LIFT - RELIEF - PLATE" : "12"}; const HOLE = 10;
// the knob's screw. The stud and the boss's thread both read these three, so
// they always match: turn THREAD_FIT up if a print binds, down if it wobbles
const THREAD_D = ${TH.d};      // screw diameter${TH.d < THREAD.d ? `: skinnier than the usual 12 mm, the stamp has no room for that boss${boss.tight ? ", nor quite for this one" : ""}` : ""}
const THREAD_PITCH = ${TH.pitch};  // mm per turn
const THREAD_FIT = ${TH.fit};   // play on diameter: the stud sits half this clear of the boss all round
const THREAD = { d: THREAD_D, pitch: THREAD_PITCH };
const STUD = ${lift ? "BRIDGE_T + HOLE - 1;   // the knob's thread: through the bridge, into the post" : "HOLE - 1;"}

${body.code}

${regionCode("stampPlate", plate, lift ? `the stamp plates, one for each of the ${f.pieces.length} openings: the outline shrunk to drop inside the blade` : "the stamp plate: the outline shrunk to drop inside the blade")}

${detailCode ? `${detailCode}\n\n` : ""}${lift ? `${regionCode("bridge", lift.bridge, "the lift bridge: a pad over each post and bars between them, the holes for the pegs and the knob")}\n\n` : ""}${SLAB}

const cutter = union(
${body.calls.map((c) => `  ${c},`).join("\n")}
);

// the stamp, face down: detail first, the plate on it, the boss on its back${lift ? ", the posts" : ""}
const stamp = difference(
  union(
${detailCode ? "    slab(stampDetail, stampDetailHoles, RELIEF),\n" : ""}    slab(stampPlate, stampPlateHoles, PLATE + 0.2, RELIEF - 0.2),
    translate([${at(boss.at)}, RELIEF + PLATE - 0.2], cylinder({ r: BOSS_R, h: BOSS_H + 0.2, $fn: 64 })),
${minor.map((p) => `    translate([${at(p.at)}, RELIEF + PLATE - 0.2], cylinder({ r: ${num(p.r)}, h: LIFT - RELIEF - PLATE + 0.2, $fn: 40 })),
    translate([${at(p.at)}, LIFT - 0.2], cylinder({ r: ${num(lift.pegR(p))}, h: BRIDGE_T - 0.4 + 0.2, $fn: 32 })),\n`).join("")}  ),
  translate([${at(boss.at)}, RELIEF + PLATE + BOSS_H - HOLE], thread({ ...THREAD, length: HOLE + 0.01, internal: true, fit: THREAD_FIT })),
);

// the knob: a fluted grip on the plate, the threaded stud standing up out of it
const knobPart = union(
  difference(
    cylinder({ r: 14, h: 12, $fn: 64 }),
    ...Array.from({ length: 8 }, (_, i) => rotate([0, 0, i * 45], translate([16.2, 0, -1], cylinder({ r: 3.4, h: 14, $fn: 24 })))),
  ),
  translate([0, 0, 11.8], thread({ ...THREAD, length: STUD })),
);
${lift ? `
// the bridge, flat on the plate: lift it straight onto the post tops to use, the way up it printed
const bridgePart = slab(bridge, bridgeHoles, BRIDGE_T);
` : ""}
// ${word} parts, kept apart: a slicer sees ${word} objects
return group(
  cutter,
  translate([${stampX}, 0, 0], stamp),
  translate([${knobX}, 0, 0], knobPart),${lift ? `\n  translate([${bridgeX}, 0, 0], bridgePart),` : ""}
);
`;
}

// How many separate pieces the stamp for this outline comes in (1 for most
// shapes). More than one gets a lift bridge; the panel says so first.
export function stampPieces(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = normalise({ ...opts, bars: 0, inner: false });
  const forStamp = prepare(loops, opts.tolerance);
  return solidsOf(clip.offset(forStamp.solid, -(o.wall / 2 + 0.5))).length;
}

// -------------------------------------------------------- 3. stencil sheet
export function stencilScad(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = { ...DEFAULTS, ...opts };
  const cols = Math.max(1, Math.round(o.cols ?? 4));
  const rows = Math.max(1, Math.round(o.rows ?? 3));
  const cell = num(o.cell ?? 26);
  // the motif, scaled into its cell with a margin so neighbours never merge
  const { solid } = prepare(scaleLoops(loops, cell * 0.78), opts.tolerance);
  const motif = clip.offset(solid, 0);
  return `// Stencil sheet${opts.label ? `: ${opts.label}` : ""}, ${cols} x ${rows}
// The shape is cut through a thin sheet ${cols * rows} times. Keep the grid small
// while you are trying things: every copy is another cut.
const T = ${num(o.sheet)};      // 1.0-1.5 mm: thinner warps, thicker blurs the powder edge
const COLS = ${cols}; const ROWS = ${rows}; const PITCH = ${cell};

${regionCode("motif", motif, `the shape, ${num(cell * 0.78)} mm across`)}

const holes = [];
for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
  const at = [-PITCH * COLS / 2 + PITCH * (c + 0.5), -PITCH * ROWS / 2 + PITCH * (r + 0.5), -1];
  for (const p of motif) holes.push(translate(at, linearExtrude({ h: T + 2 }, polygon(p))));
}

return difference(
  translate([-PITCH * COLS / 2, -PITCH * ROWS / 2, 0], cube([PITCH * COLS, PITCH * ROWS, T])),
  ...holes,
);
`;
}

// --------------------------------------------------------- 4. rolling stamp
// How a roller carries its picture: small copies in rows, or the picture
// itself wrapped round the barrel, once or a few times, as big as fits.
export const PATTERNS = [
  { id: "repeat", label: "Repeat", blurb: "small copies in rows round the roller" },
  { id: "wrap", label: "Wrap", blurb: "the picture itself, wrapped round the roller" },
];

// WRAP. A flat outline cannot be bent, so the picture is cut into strips
// about 2 mm wide, each laid flat on the barrel at its own angle: at an 18 mm
// radius a 2 mm strip stands 0.03 mm proud of the true curve at its edges,
// well under a printed layer. The picture's width goes ROUND the barrel and
// its height ALONG it, so it rolls out left to right; that turn is itself a
// mirror, and the roll is another, so the picture is laid on as it was drawn
// and reads the right way round in the dough. Its inner lines are kept (a
// roller presses the whole drawing, not a silhouette), less hairlines under
// 0.6 mm that would not print.
function rollerWrap(clip, loops, o, R, len, around) {
  const { solid, holes } = prepare(o.mirror ? mirrorLoops(loops) : loops, o.tolerance);
  let ink = clip.offset([...solid, ...holes.map((p) => p.slice().reverse())], 0);
  const b0 = boxOf(solidsOf(ink));
  const circ = 2 * Math.PI * R, sector = circ / around;
  const k = Math.min((sector * 0.94) / (b0.w || 1), (len - 6) / (b0.h || 1));
  const cx = (b0.lo[0] + b0.hi[0]) / 2, cy = (b0.lo[1] + b0.hi[1]) / 2;
  ink = ink.map((p) => p.map(([x, y]) => [num((x - cx) * k), num((y - cy) * k)]));
  ink = clip.offset(clip.offset(ink, -0.3, true), 0.3, true);
  const n = Math.max(3, Math.ceil(sector / 2)), sw = sector / n, big = len;
  const strips = [];
  for (let i = 0; i < n; i++) {
    const x0 = -sector / 2 + i * sw, mid = x0 + sw / 2;
    // each strip overlaps its neighbours by a hair, so they fuse into one relief
    const piece = clip.intersect(ink, [[x0 - 0.05, -big], [x0 + sw + 0.05, -big], [x0 + sw + 0.05, big], [x0 - 0.05, big]]);
    if (!solidsOf(piece).length) continue;
    // round the barrel: x (round) becomes Y, y (along) becomes X
    const local = piece.map((p) => p.map(([x, y]) => [num(y), num(x - mid)]).reverse());
    strips.push({ a: num((-mid / R) * (180 / Math.PI)), solids: solidsOf(local), holes: holesOf(local) });
  }
  return { strips, k, w: b0.w * k, h: b0.h * k, sector };
}

export function rollerScad(loops, opts = {}) {
  const clip = needClip(opts.clip);
  const o = { ...DEFAULTS, ...opts };
  const R = num(o.radius ?? 18);
  const len = num(o.length ?? 60);
  if (o.pattern === "wrap") {
    const N = Math.max(1, Math.min(8, Math.round(o.around ?? 1)));
    const wr = rollerWrap(clip, loops, o, R, len, N);
    const rows = wr.strips.map((st) => `  [${st.a}, [${st.solids.map(fmt).join(", ")}], [${st.holes.map(fmt).join(", ")}]],`).join("\n");
    return `// Rolling stamp${opts.label ? `: ${opts.label}` : ""}, the picture wrapped round ${N === 1 ? "once" : `${N} times`}
// The barrel is ${num(2 * Math.PI * R)} mm round; the picture is ${num(wr.w)} x ${num(wr.h)} mm on it,
// its width going round and its height along, so it rolls out left to right
// and reads the right way round in the dough. It is laid on in ${wr.strips.length} flat strips
// about ${num(wr.sector / Math.max(3, Math.ceil(wr.sector / 2)))} mm wide, each at its own angle: flat
// that narrow, they follow the curve to within a printed layer.
const R = ${R}; const LEN = ${len}; const N = ${N};
const RELIEF = ${num(o.relief ?? 1.4)};
const AXLE = ${num(o.axle ?? 4.2)};     // for a 4 mm rod

// [angle round the barrel, the strip's outlines, its holes], for one copy
const STRIPS = [
${rows}
];

${SLAB}

const marks = [];
for (let j = 0; j < N; j++) for (const [a, outlines, holes] of STRIPS) {
  // sinks 0.5 INTO the barrel: resting exactly on it is the coincident-face trap
  marks.push(rotate([a - j * 360 / N, 0, 0], translate([LEN / 2, 0, R - 0.5], slab(outlines, holes, RELIEF + 0.5))));
}

// stood on its end, z = 0 up to LEN: only the relief overhangs, by its own ${num(o.relief ?? 1.4)} mm
return rotate([0, -90, 0], difference(
  union(rotate([0, 90, 0], cylinder({ r: R, h: LEN, $fn: 120 })), ...marks),
  rotate([0, 90, 0], translate([0, 0, -1], cylinder({ r: AXLE / 2, h: LEN + 2, $fn: 32 }))),
));
`;
  }
  const around = Math.max(2, Math.round(o.around ?? 4));
  const along = Math.max(1, Math.round(o.along ?? 3));
  const fit = num(o.motifFit ?? 12);
  // rolled out, the barrel prints the motif the other way round: drawn mirrored
  const { solid } = prepare(scaleLoops(o.mirror ? loops : mirrorLoops(loops), fit), opts.tolerance);
  const motif = clip.offset(solid, 0);
  const circ = 2 * Math.PI * R;
  return `// Rolling stamp${opts.label ? `: ${opts.label}` : ""}, ${around} around x ${along} along
// The barrel is ${num(circ)} mm round, so ${around} motifs land every ${num(circ / around)} mm.
// Match the motif to that spacing or the pattern jumps where it wraps. It is
// drawn mirrored: rolled out, it prints the way round it was picked.
const R = ${R}; const LEN = ${len}; const N = ${around}; const M = ${along};
const RELIEF = ${num(o.relief ?? 1.4)};
const AXLE = ${num(o.axle ?? 4.2)};     // for a 4 mm rod

${regionCode("motif", motif, `the shape, ${fit} mm across`)}

${SLAB}

const marks = [];
for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) {
  // sinks 0.5 INTO the barrel: resting exactly on it is the coincident-face trap
  marks.push(rotate([i * 360 / N, 0, 0], translate([LEN / (M + 1) * (k + 1), 0, R - 0.5], slab(motif, motifHoles, RELIEF + 0.5))));
}

// stood on its end, z = 0 up to LEN: on its side the barrel sank half into
// the plate and its underside needed supports; upright only the relief
// overhangs, by its own ${num(o.relief ?? 1.4)} mm
return rotate([0, -90, 0], difference(
  union(rotate([0, 90, 0], cylinder({ r: R, h: LEN, $fn: 96 })), ...marks),
  rotate([0, 90, 0], translate([0, 0, -1], cylinder({ r: AXLE / 2, h: LEN + 2, $fn: 32 }))),
));
`;
}

export const KINDS = [
  { id: "cutter", label: "Cutter", short: "Cutter", blurb: "blade + rim, the classic", make: cutterScad },
  { id: "stamp", label: "Cutter + stamp", short: "+ Stamp", blurb: "with a screw-in knob", make: stampScad },
  { id: "stencil", label: "Stencil sheet", short: "Stencil", blurb: "repeating grid, cut through", make: stencilScad },
  { id: "roller", label: "Rolling stamp", short: "Roller", blurb: "motif round a roller", make: rollerScad },
];

// What the user is about to wait for, and why.
//
// Cost is driven by the number of SEPARATE pieces, not by point count. Measured
// on this kernel at 80 mm, after thinning: one blade 3.4 s, three 11.8 s, five
// 35 s. Thinning the outline from 1,430 points to 202 barely moved it; adding a
// fourth piece nearly doubles it.
//
// The answer is not to drop pieces — a multi-part icon that comes back missing
// its arms is the failure this whole file exists to avoid — so the answer is to
// say so first. A wait you were warned about is a wait; the same wait unannounced
// is a hang.
//
// OUTLINES and PIECES are different counts, and saying so wrongly is worse
// than saying nothing. A traced salmon comes in as four outlines — body, tail,
// fin, gill — that all overlap, so their blades fuse into ONE cutter. Counting
// outlines and calling them "4 cutters" told the user something false about
// what would come off the printer.
//
// Build cost still tracks OUTLINES, because each one is its own offset and
// boolean. So the two are reported separately: how long it will take comes
// from the outline count, how many cutters they get comes from the groups.
function pieceGroups(solid) {
  const box = (l) => {
    const xs = l.points.map((p) => p[0]), ys = l.points.map((p) => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const boxes = solid.map(box);
  // Bounding boxes, not true polygon intersection: overlapping boxes on
  // outlines that do not quite touch would merge two groups into one and
  // UNDER-report the count. That is the safe direction to be wrong in — it
  // promises fewer separate cutters than you might get, never more.
  const parent = boxes.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const hit = (a, b) => !(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]);
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (hit(boxes[i], boxes[j])) parent[find(i)] = find(j);
    }
  }
  return new Set(boxes.map((_, i) => find(i))).size;
}

export function pieceNote(loops) {
  const solid = (loops || []).filter((l) => !l.hole);
  const n = solid.length;
  if (n <= 1) return "";
  const groups = pieceGroups(solid);
  const slow = n >= 3
    ? " — the build grows steeply past three outlines (about 12 s for three, 35 s for five)"
    : "";
  if (groups === 1) return `${n} overlapping outlines that fuse into one cutter${slow}`;
  return `${n} outlines in ${groups} separate pieces — that is ${groups} cutters${slow}`;
}

export function makeKit(kind, loops, opts) {
  const k = KINDS.find((x) => x.id === kind);
  if (!k) throw new Error(`cutter: unknown kit "${kind}" — try ${KINDS.map((x) => x.id).join(", ")}`);
  const src = k.make(loops, opts);
  // the spool its card in the cookie cutter panel is drawn in, so the plate
  // shows the same filament; under the first line, which names the kit
  if (!opts?.filament || !/^[\w-]+$/.test(opts.filament)) return src;
  const nl = src.indexOf("\n");
  return `${src.slice(0, nl + 1)}// filament: ${opts.filament}\n${src.slice(nl + 1)}`;
}

// ----------------------------------------------- an outline already on the plate
//
// "Make a cutter from THIS" is the common case: the user traced a photo, or
// wrote an extrude, and wants a blade round what they already have. Both
// dialects spell a 2D outline the same way — polygon([[x,y], ...]) — so one
// reader covers BREPcode and OpenSCAD without knowing which it is looking at.
//
// Text, not geometry, on purpose. The alternative is slicing the built mesh at
// z, which needs the kernel, a built model, and a guess about which z is the
// interesting one. The source already says what the outline is.

// Balanced-paren scan. A regex cannot do this: point lists contain brackets and
// nested calls, and stopping at the first ")" truncates the outline — which
// would silently lose the tail of a shape, the exact failure this file exists
// to avoid.
function callArgs(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") { if (--depth === 0) return src.slice(open + 1, i); }
    else if (c === '"' || c === "'") { while (++i < src.length && src[i] !== c) if (src[i] === "\\") i++; }
  }
  return null;
}

const PAIR = /\[\s*(-?[\d.]+(?:e-?\d+)?)\s*,\s*(-?[\d.]+(?:e-?\d+)?)\s*\]/g;

const pointList = (text) => {
  // the first [[..],[..]] literal in the argument text, whatever precedes it
  const m = text.match(/\[\s*\[[\s\S]*\]\s*\]/);
  if (!m) return null;
  const pts = [];
  for (const pair of m[0].matchAll(PAIR)) {
    const x = +pair[1], y = +pair[2];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    pts.push([x, y]);
  }
  // ALL of them, or none. A point written as an expression — [W, 0], [0, S*2] —
  // cannot be read from text, and keeping the pairs that happen to be numeric
  // hands back an outline that is a different shape from the one on screen. So
  // if anything that looked like a point did not parse as one, decline and let
  // the caller fall back to icon search.
  if (/\[/.test(m[0].replace(PAIR, "").slice(1, -1))) return null;
  return pts.length >= 3 ? pts : null;
};

const inside = (pt, poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1])
      && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-12) + xi) hit = !hit;
  }
  return hit;
};

export function loopsFromCode(src) {
  if (typeof src !== "string") return [];
  const raw = [];
  for (const m of src.matchAll(/\bpolygon\s*\(/g)) {
    const args = callArgs(src, m.index + m[0].length - 1);
    const pts = args && pointList(args);
    if (pts) raw.push(pts);
  }
  if (!raw.length) return [];

  // Which loops are holes is decided by CONTAINMENT, not by reading the
  // difference() around them. A ring nested inside another is a hole at odd
  // depth and an island again at even depth, which is what an O inside a Q
  // needs — and it works the same whether the source spelled it as a
  // difference, a second module, or a list comprehension.
  return raw.map((pts) => {
    const depth = raw.reduce((n, other) =>
      other !== pts && inside(pts[0], other) ? n + 1 : n, 0);
    return { hole: depth % 2 === 1, points: pts };
  });
}

// Scale an outline so its longest side is `size` mm, keeping it centred. The
// generators take millimetres and do not rescale — a 500-unit SVG trace fed
// straight in produces a half-metre cutter with a 0.9 mm wall.
export function scaleLoops(loops, size) {
  if (!Array.isArray(loops) || !loops.length) return loops;
  if (!Number.isFinite(+size) || +size <= 0) throw new Error(`cutter: ${size} is not a size in mm`);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const l of loops) for (const [x, y] of l.points) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const span = Math.max(maxX - minX, maxY - minY);
  if (!(span > 0)) throw new Error("cutter: that outline has no size to scale");
  const k = +size / span, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return loops.map((l) => ({
    hole: l.hole,
    points: l.points.map(([x, y]) => [+((x - cx) * k).toFixed(3), +((y - cy) * k).toFixed(3)]),
  }));
}

// ------------------------------------------------------------- Iconify
//
// api.iconify.design serves ~200k icons and sends
// access-control-allow-origin: *, so the browser can fetch it directly with no
// key and no proxy. Verified against the live API.
export const ICONIFY = "https://api.iconify.design";

export async function searchIcons(query, { limit = 48, fetchImpl = fetch } = {}) {
  const q = String(query || "").trim();
  if (!q) return [];
  const url = `${ICONIFY}/search?query=${encodeURIComponent(q)}&limit=${Math.min(999, limit)}`;
  const r = await fetchImpl(url);
  if (!r.ok) throw new Error(`icon search failed (${r.status})`);
  const j = await r.json();
  return Array.isArray(j?.icons) ? j.icons : [];
}

// "mdi:heart" -> its SVG text. Solid, filled icons make good cutters; a
// stroke-only icon has no area to cut around and svgToLoops says so.
export async function iconSvg(name, { size = 256, fetchImpl = fetch } = {}) {
  const id = String(name || "").trim();
  if (!/^[\w.-]+:[\w.-]+$/.test(id)) {
    throw new Error(`"${name}" is not an icon id — they look like "mdi:heart"`);
  }
  const [prefix, icon] = id.split(":");
  const r = await fetchImpl(`${ICONIFY}/${prefix}/${icon}.svg?height=${size}`);
  if (!r.ok) throw new Error(`could not fetch ${id} (${r.status})`);
  const text = await r.text();
  if (!/<svg/i.test(text)) throw new Error(`${id} did not come back as an SVG`);
  return text;
}

// Many icons in a few requests: one per icon set, each carrying every icon
// asked of it. A search shows 48 cutters, and fetching 48 SVGs one by one is
// what gets a visitor rate-limited after their third search. Returns a Map of
// "set:name" -> SVG text; an icon the answer leaves out is simply not in it.
export async function iconSvgs(names, { fetchImpl = fetch } = {}) {
  const sets = new Map();
  for (const n of names || []) {
    const [prefix, icon, more] = String(n).split(":");
    if (more !== undefined || !/^[\w.-]+$/.test(prefix || "") || !/^[\w.-]+$/.test(icon || "")) continue;
    if (!sets.has(prefix)) sets.set(prefix, []);
    sets.get(prefix).push(icon);
  }
  const out = new Map();
  await Promise.all([...sets].map(async ([prefix, icons]) => {
    try {
      const r = await fetchImpl(`${ICONIFY}/${prefix}.json?icons=${icons.join(",")}`);
      if (!r.ok) return;
      const j = await r.json();
      for (const icon of icons) {
        const d = j?.icons?.[icon];
        if (typeof d?.body !== "string") continue;
        const box = [d.left ?? j.left ?? 0, d.top ?? j.top ?? 0, d.width ?? j.width ?? 16, d.height ?? j.height ?? 16];
        out.set(`${prefix}:${icon}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}">${d.body}</svg>`);
      }
    } catch { /* that set is fetched icon by icon instead */ }
  }));
  return out;
}

export const iconPreview = (name, size = 48) => {
  const [prefix, icon] = String(name).split(":");
  return `${ICONIFY}/${prefix}/${icon}.svg?height=${size}`;
};

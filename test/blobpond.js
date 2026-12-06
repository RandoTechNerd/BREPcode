// Colour pond (viewer/tools/blobpond.js): the pure half.
import { pictureBlobs, autoClaims, owners, claimColour, claimShares, pondLayout, rgbToLab, deltaE, nearestBlob } from "../viewer/tools/blobpond.js";
import { kmeansColors } from "../viewer/tools/filamentpaint.js";

let pass = 0, fail = 0;
const check = (name, ok, info = "") => { if (ok) { pass++; console.log("  PASS ", name); } else { fail++; console.log("  FAIL ", name, info); } };

// A picture like the one that went wrong: mostly red and blue with noise, a
// small green patch and a thin dark outline (k-means on 4 gave two reds, a
// blue and a skin colour, and lost both the green and the dark).
function picture(W = 200, H = 140) {
  const data = new Uint8ClampedArray(W * H * 4);
  let s = 3;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const q = (y * W + x) * 4;
    const dx = (x - W / 2) / (W * 0.4), dy = (y - H / 2) / (H * 0.4), r = Math.hypot(dx, dy);
    let c;
    if (Math.abs(r - 1) < 0.025) c = [20, 18, 24];                 // dark outline
    else if (r < 1) c = [88, 92, 200];                             // blue disc
    else c = rnd() < 0.5 ? [196, 40, 52] : [150, 30, 60];          // noisy red
    if (x > 60 && x < 74 && y > 50 && y < 62) c = [40, 170, 70];   // small green patch
    const j = (rnd() - 0.5) * 18;
    data[q] = c[0] + j; data[q + 1] = c[1] + j; data[q + 2] = c[2] + j; data[q + 3] = 255;
  }
  return { width: W, height: H, data };
}
const img = picture();
const near = (rgb, target) => deltaE(rgbToLab(rgb), rgbToLab(target.map((v) => v / 255)));

{
  const B = pictureBlobs(img);
  check("about 28 blobs", B.blobs.length >= 20 && B.blobs.length <= 28, B.blobs.length);
  check("shares add to 1", Math.abs(B.blobs.reduce((a, b) => a + b.share, 0) - 1) < 1e-9);
  check("the click map covers the picture", B.map.length === B.mw * B.mh && B.mw === 200 && [...B.map].every((v) => v >= 0 && v < B.blobs.length));

  const claims = autoClaims(B.blobs, 4);
  const cols = claims.map((c) => B.blobs[c.seed].rgb);
  const has = (t, tol = 22) => cols.some((c) => near(c, t) < tol);
  check("auto-pick finds the dark outline", has([20, 18, 24]), JSON.stringify(cols.map((c) => c.map((v) => Math.round(v * 255)))));
  check("auto-pick finds the small green", has([40, 170, 70]));
  check("auto-pick finds the blue", has([88, 92, 200]));
  check("auto-pick finds a red", has([196, 40, 52], 30) || has([150, 30, 60], 30));
  check("claims sorted dark to light", claims.every((c, i) => !i || B.blobs[claims[i - 1].seed].lab[0] <= B.blobs[c.seed].lab[0]));

  // plain k-means on 4 (the old Pick colours) loses the green: the reason for the pond
  const km = kmeansColors(img, 4);
  check("(old k-means on 4 misses the green)", !km.some((c) => near(c, [40, 170, 70]) < 22));

  // ownership: seeds own themselves; reach 0 owns nothing else
  const bare = claims.map((c) => ({ seed: c.seed, reach: 0 }));
  const o0 = owners(B.blobs, bare);
  check("reach 0: each filament owns only its blob", o0.filter((v) => v >= 0).length === 4);
  // growing the red's reach absorbs the other red shade
  const ri = claims.findIndex((c) => near(B.blobs[c.seed].rgb, [196, 40, 52]) < 30 || near(B.blobs[c.seed].rgb, [150, 30, 60]) < 30);
  bare[ri].reach = 60;
  const o1 = owners(B.blobs, bare);
  const absorbed = B.blobs.filter((b, i) => o1[i] === ri);
  check("a big reach absorbs both red shades", absorbed.some((b) => near(b.rgb, [196, 40, 52]) < 25) && absorbed.some((b) => near(b.rgb, [150, 30, 60]) < 25));
  check("...but not the blue or the green", !absorbed.some((b) => near(b.rgb, [88, 92, 200]) < 20 || near(b.rgb, [40, 170, 70]) < 20));
  const mix = claimColour(B.blobs, o1, ri);
  check("its colour is the mix, between the two reds", mix && near(mix, [173, 35, 56]) < 15, mix?.map((v) => Math.round(v * 255)));
  // auto claims: every blob within reach is its nearest seed's
  const oa = owners(B.blobs, claims);
  check("auto-pick: each blob goes to its nearest filament", B.blobs.every((b, i) => oa[i] < 0 || claims.every((c) => deltaE(b.lab, B.blobs[c.seed].lab) >= deltaE(b.lab, B.blobs[claims[oa[i]].seed].lab) - 1e-9)));
  // growing a filament steals from a neighbour (the stronger pull wins)
  const g = claims.map((c) => ({ ...c }));
  const darkI = 0, darkSeed = g[darkI].seed;
  const victim = B.blobs.findIndex((b, i) => oa[i] >= 0 && oa[i] !== darkI && claims[oa[i]].seed !== i);
  if (victim >= 0) {
    g[darkI].reach = deltaE(B.blobs[victim].lab, B.blobs[darkSeed].lab) + g[oa[victim]].reach;
    check("a grown filament steals a blob from its neighbour", owners(B.blobs, g)[victim] === darkI);
  } else check("a grown filament steals a blob from its neighbour", false, "no absorbed blob to steal");
  const sh = claimShares(B.blobs, o1, 4);
  check("the red filament covers the red half of the picture", sh[ri] > 0.3 && sh[ri] < 0.6, sh[ri]);
  check("a seed is always its own claim's, even inside another reach", owners(B.blobs, [{ seed: bare[0].seed, reach: 999 }, { seed: bare[1].seed, reach: 0 }])[bare[1].seed] === 1);
  check("nearestBlob finds the green blob", near(B.blobs[nearestBlob(B.blobs, [40 / 255, 170 / 255, 70 / 255])].rgb, [40, 170, 70]) < 22);

  // layout: inside the box and no overlaps
  const L = pondLayout(B.blobs, 300, 230);
  check("every blob inside the pond", L.pos.every(([x, y], i) => x - L.rad[i] >= 0 && y - L.rad[i] >= 0 && x + L.rad[i] <= 300 && y + L.rad[i] <= 230));
  let worst = 0;
  for (let i = 0; i < L.pos.length; i++) for (let j = i + 1; j < L.pos.length; j++) {
    worst = Math.max(worst, L.rad[i] + L.rad[j] - Math.hypot(L.pos[i][0] - L.pos[j][0], L.pos[i][1] - L.pos[j][1]));
  }
  check("blobs barely overlap (< 3 px)", worst < 3, worst.toFixed(1));
  check("a bigger share is a bigger blob", (() => { const i = B.blobs.reduce((m, b, k) => (b.share > B.blobs[m].share ? k : m), 0); return L.rad.every((r) => r <= L.rad[i] + 1e-9); })());
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

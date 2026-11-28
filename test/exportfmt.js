// Export formats: OBJ conversion and the hand-rolled 3MF package. The 3MF is
// validated by actually unzipping it (jszip) and parsing the mesh XML back.

import { cube, cylinder, difference, translate, build, toSTL } from "../index.js";
import {
  stlToObj, stlTo3MF, colored3MF, splitConnectedParts, layoutOnPlates, partsPlate3MF, plateOrigin,
  embedPage, MV_CDN,
} from "../viewer/exporters.js";
import JSZip from "jszip";
import { readFileSync } from "node:fs";

let pass = 0, fail = 0;
function check(label, ok, detail = "") {
  if (ok) { pass++; console.log(`  PASS  ${label}`); }
  else { fail++; console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
}

const r = await build(difference(
  cube([20, 20, 8]),
  translate([10, 10, -1], cylinder({ r: 4, h: 10, $fn: 32 })),
));
const stl = toSTL(r, "t");
const facets = (stl.match(/facet normal/g) || []).length;

console.log("\nOBJ\n");
const obj = stlToObj(stl, "part");
const objVerts = (obj.match(/^v /gm) || []).length;
const objFaces = (obj.match(/^f /gm) || []).length;
check("face count matches STL facets", objFaces === facets, `${objFaces} vs ${facets}`);
check("vertices deduplicated", objVerts < facets * 3, `${objVerts} verts for ${facets} facets`);
check("indices are 1-based and in range", (() => {
  for (const m of obj.matchAll(/^f (\d+) (\d+) (\d+)$/gm)) {
    for (const g of [m[1], m[2], m[3]]) {
      const i = +g;
      if (i < 1 || i > objVerts) return false;
    }
  }
  return true;
})());

console.log("\n3MF\n");
const mf = stlTo3MF(stl, "part");
check("starts with zip magic PK", mf[0] === 0x50 && mf[1] === 0x4b);

const zip = await JSZip.loadAsync(mf);   // validates central directory + CRCs
const names = Object.keys(zip.files).sort();
check("package structure", JSON.stringify(names) ===
  JSON.stringify(["3D/3dmodel.model", "[Content_Types].xml", "_rels/.rels"]), names.join(", "));

const model = await zip.file("3D/3dmodel.model").async("string");
const triCount = (model.match(/<triangle /g) || []).length;
const vertCount = (model.match(/<vertex /g) || []).length;
check("model XML declares millimetres", model.includes('unit="millimeter"'));
check("triangle count matches STL", triCount === facets, `${triCount} vs ${facets}`);
check("vertex count matches OBJ dedupe", vertCount === objVerts, `${vertCount} vs ${objVerts}`);
check("triangle indices in range", (() => {
  for (const m of model.matchAll(/v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)) {
    for (const g of [m[1], m[2], m[3]]) if (+g >= vertCount) return false;
  }
  return true;
})());
check("rels points at the model", (await zip.file("_rels/.rels").async("string")).includes("/3D/3dmodel.model"));

// ---- where the part lands on the plate --------------------------------
//
// A slicer's plate origin is its FRONT-LEFT corner, and models here are built
// around 0,0 — so a 3MF written as-modelled opens in the corner with half the
// part off the bed. That is what a user hit with a four-colour Benchy in Orca.
console.log("\n3MF plate placement\n");

const boundsOfModel = (xml) => {
  const b = { x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] };
  for (const m of xml.matchAll(/<vertex x="([-\d.eE]+)" y="([-\d.eE]+)" z="([-\d.eE]+)"\/>/g)) {
    const v = { x: +m[1], y: +m[2], z: +m[3] };
    for (const a of ["x", "y", "z"]) {
      b[a][0] = Math.min(b[a][0], v[a]);
      b[a][1] = Math.max(b[a][1], v[a]);
    }
  }
  return {
    centre: ["x", "y", "z"].map((a) => +((b[a][0] + b[a][1]) / 2).toFixed(3)),
    size: ["x", "y", "z"].map((a) => +(b[a][1] - b[a][0]).toFixed(3)),
    minZ: +b.z[0].toFixed(3),
  };
};
const modelOf = async (bytes) =>
  (await JSZip.loadAsync(bytes)).file("3D/3dmodel.model").async("string");

const placed = boundsOfModel(await modelOf(stlTo3MF(stl, "part")));
check("centred on a 256 × 256 plate by default",
  placed.centre[0] === 128 && placed.centre[1] === 128, placed.centre.join(", "));
check("...standing ON the bed, not through it", placed.minZ === 0, String(placed.minZ));
check("...with the geometry itself untouched",
  placed.size.join(",") === "20,20,8", placed.size.join(", "));

const mini = boundsOfModel(await modelOf(stlTo3MF(stl, "part", { plate: { x: 180, y: 180 } })));
check("a smaller plate centres on ITS middle",
  mini.centre[0] === 90 && mini.centre[1] === 90, mini.centre.join(", "));

const asIs = boundsOfModel(await modelOf(stlTo3MF(stl, "part", { plate: null })));
check("plate: null keeps the model's own coordinates",
  asIs.centre[0] === 10 && asIs.centre[1] === 10, asIs.centre.join(", "));

// A multi-colour model must move as ONE assembly: centring each colour on its
// own middle would take the model apart.
const twoParts = [
  { color: "#c0392b", verts: [[0, 0, 0], [10, 0, 0], [0, 10, 0], [0, 0, 5]],
    tris: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]] },
  { color: "#1e2a78", verts: [[20, 0, 0], [30, 0, 0], [20, 10, 0], [20, 0, 5]],
    tris: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]] },
];
const colour = boundsOfModel(await modelOf(colored3MF(twoParts, "part")));
check("a colour 3MF centres the whole assembly",
  colour.centre[0] === 128 && colour.centre[1] === 128, colour.centre.join(", "));
check("...without pulling its parts apart",
  colour.size.join(",") === "30,10,5", colour.size.join(", "));

// ---- parts laid out on plates -----------------------------------------
//
// "Part" is decided by CONNECTIVITY: a two-colour piece whose colours share
// vertices is one part; two pieces of the same colour are two. The laid-out
// export then packs every part side by side on the bed, each on z=0.
console.log("\n3MF parts laid out\n");

// a closed-ish tetra soup at an offset, in a colour
const tetra = (ox, oy, oz, color) => ({
  color,
  verts: [[ox, oy, oz], [ox + 10, oy, oz], [ox, oy + 10, oz], [ox, oy, oz + 6]],
  tris: [[0, 2, 1], [0, 1, 3], [1, 2, 3], [0, 3, 2]],
});
{
  // same colour, far apart -> 2 parts; two colours SHARING vertices -> 1 part
  const separate = splitConnectedParts([tetra(0, 0, 0, "#aa0000"), tetra(60, 0, 0, "#aa0000")]);
  check("two islands of one colour are two parts", separate.length === 2, String(separate.length));
  const shared = splitConnectedParts([
    tetra(0, 0, 0, "#aa0000"),
    { color: "#0000aa", verts: [[10, 0, 0], [0, 10, 0], [0, 0, 6], [8, 8, 8]],
      tris: [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]] },   // reuses the tetra's corners
  ]);
  check("two colours sharing vertices stay ONE part", shared.length === 1, String(shared.length));
  check("...and that part keeps both colours",
    shared[0]?.groups.length === 2, String(shared[0]?.groups.length));
}
{
  // The app hands this ONE GROUP PER FACE, each with its own copy of the
  // corners. Keying by the index inside the group left every part as open
  // triangle soup: a cube came out 24 corners and 24 open edges.
  const C = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
  const quads = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const perFace = quads.map((q) => ({ color: "#aa0000", verts: q.map((i) => [...C[i]]), tris: [[0, 1, 2], [0, 2, 3]] }));
  const parts = splitConnectedParts(perFace);
  const g = parts[0]?.groups[0];
  const edges = new Map();
  for (const t of g?.tris || []) for (let k = 0; k < 3; k++) {
    const e = [t[k], t[(k + 1) % 3]].sort((a, b) => a - b).join();
    edges.set(e, (edges.get(e) || 0) + 1);
  }
  check("a cube given face by face is one part with 8 corners", parts.length === 1 && g?.verts.length === 8,
    `${parts.length} part(s), ${g?.verts.length} corners`);
  check("...and closed: every edge shared by exactly two triangles", [...edges.values()].every((n) => n === 2),
    `${[...edges.values()].filter((n) => n !== 2).length} open edges`);
}
{
  // an assembly: a lid FLOATING ABOVE a base, same x/y — assembled they overlap
  // in plan view, laid out they must sit apart, both ON the bed
  const base = tetra(0, 0, 0, "#aa0000");
  const lid = tetra(0, 0, 30, "#0000aa");
  const files = partsPlate3MF([base, lid], "jar", { plate: { x: 200, y: 200 } });
  check("one plate is enough for two small parts", files.length === 1, String(files.length));
  check("...reporting both parts", files[0].parts === 2, String(files[0]?.parts));
  const xml = await modelOf(files[0].bytes);
  const b = boundsOfModel(xml);
  check("everything stands on the bed (the floating lid came down)", b.minZ === 0, String(b.minZ));
  check("the layout fits the plate",
    b.centre[0] > 0 && b.centre[0] < 200 && b.size[0] <= 200 && b.size[1] <= 200,
    `centre ${b.centre.join(",")} size ${b.size.join(",")}`);
  check("parts are separate build items", (xml.match(/<item /g) || []).length === 2);
  check("each part is its own object with components",
    (xml.match(/<components>/g) || []).length === 2);
  // laid out means NOT overlapping: the two tetras share x 0..10 as modelled,
  // so if the second still overlaps the first the layout did nothing
  const xs = [...xml.matchAll(/<vertex x="([-\d.eE]+)"/g)].map((m) => +m[1]);
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  check("the two parts sit apart, not on top of each other",
    Math.max(...xs) - Math.min(...xs) > 20, `x span ${(Math.max(...xs) - Math.min(...xs)).toFixed(1)}`);
  void mid;
}
{
  // parts that cannot share a plate spill onto plate 2 and 3 — inside the
  // SAME file. A browser allows one download per click, so a file per plate
  // lost every plate but the first.
  const big = (ox) => tetra(ox, 0, 0, "#00aa00");
  // 150mm footprints on a 200mm plate: one per plate, no two ways about it
  const files = partsPlate3MF(
    [big(0), big(100), big(200)].map((t) => ({ ...t, verts: t.verts.map(([x, y, z]) => [x * 15, y * 15, z]) })),
    "wide", { plate: { x: 200, y: 200 }, gap: 8 });
  check("oversized batch spills onto more plates", files[0]?.plates === 3, String(files[0]?.plates));
  check("...all in one file, with no suffix", files.length === 1 && files[0].suffix === "",
    `${files.length} file(s) ${files.map((f) => JSON.stringify(f.suffix)).join(" ")}`);
  check("...and no part is lost in the split", files[0]?.parts === 3, String(files[0]?.parts));
  // The plate list Bambu Studio / OrcaSlicer read: a <plate> per plate, each
  // naming the objects on it. Checked against Bambu Studio 2.7's command line
  // by round-trip: three plates come back, one part on each. (The desktop app
  // ignores it for a non-Bambu file and opens on one plate; see exporters.js.)
  const zip = await JSZip.loadAsync(files[0].bytes);
  const config = await zip.file("Metadata/model_settings.config").async("string");
  const plateBlocks = config.split("<plate>").slice(1);
  check("the slicer config lists every plate", plateBlocks.length === 3, String(plateBlocks.length));
  check("...numbered from 1", /plater_id" value="1"/.test(plateBlocks[0]) && /plater_id" value="3"/.test(plateBlocks[2]));
  const perPlate = plateBlocks.map((b) => (b.match(/<model_instance>/g) || []).length);
  check("...with one part on each", perPlate.join() === "1,1,1", perPlate.join());
  const named = plateBlocks.flatMap((b) => [...b.matchAll(/object_id" value="(\d+)"/g)].map((m) => m[1]));
  const built = [...(await modelOf(files[0].bytes)).matchAll(/<item objectid="(\d+)"/g)].map((m) => m[1]);
  check("...naming exactly the build items", named.sort().join() === built.sort().join(),
    `${named.join()} vs ${built.join()}`);
  // and the coordinates agree with the list: plate 2 sits beside plate 1,
  // plate 3 in the row behind, so a slicer with no plate list still shows
  // the spill-over grouped, not stacked on plate 1
  const [o1, o2, o3] = [0, 1, 2].map((i) => plateOrigin(i, 3, { x: 200, y: 200 }));
  check("plate 2 is to the right of plate 1, plate 3 in front of it",
    o1[0] === 0 && o2[0] > 200 && o2[1] === 0 && o3[0] === 0 && o3[1] < -200, `${o2} / ${o3}`);
  // at the slicers' own stride: Bambu Studio and OrcaSlicer put a part on
  // the plate its footprint lands in, and their plates step by 1.2 beds
  check("...at exactly the stride Bambu Studio and OrcaSlicer draw plates",
    Math.abs(o2[0] - 240) < 1e-9 && Math.abs(o3[1] + 240) < 1e-9, `${o2} / ${o3}`);
  const b = boundsOfModel(await modelOf(files[0].bytes));
  check("the file's footprint spans more than one plate",
    b.size[0] > 200 && b.size[1] > 200, `size ${b.size.join(",")}`);
}

console.log("\nthe shared page is a way IN, not a dead end\n");
{
  // The page someone is actually handed. Two things about it are easy to get
  // quietly wrong: it shows nothing for seconds while megabytes of base64 GLB
  // decode, and it offers no route back to the source.
  const GLB = "R0lGODlhAQABAAAAACw=";        // stand-in; the builder never parses it
  const look = { bg: "#101820", exposure: 1.1, shadow: 0.8 };

  const bare = embedPage({ glbBase64: GLB, title: "bracket", look });
  check("it is a whole document", bare.trim().startsWith("<!doctype html>"));
  check("the model is inlined, so the file stands alone",
    bare.includes("data:model/gltf-binary;base64," + GLB));
  check("the viewer script is the pinned model-viewer", bare.includes(MV_CDN));
  check("the editor lighting travels with it",
    bare.includes('exposure="1.1"') && bare.includes('shadow-intensity="0.8"')
      && bare.includes("#101820"));
  check("it credits BREPcode", /brepcode\.com/.test(bare));
  // Glass and glitter refract their SURROUNDINGS. glTF cannot carry an
  // environment, so with none supplied a transmissive part renders as a dark
  // blob — which is how a Fairy Floss model used to arrive on a published
  // page. "neutral" is model-viewer's own built-in studio, so it costs no
  // download.
  check("an environment is supplied, or transmission has nothing to refract",
    bare.includes('environment-image="neutral"'));
  check("the model's own name is shown, not only in the tab",
    /class="bc-title"/.test(bare) && bare.includes(">bracket<"));

  // Without a poster there is nothing to reveal, so the lazy attributes must
  // NOT be claimed — in the markup they would simply be untrue.
  check("no poster => no reveal attributes",
    !bare.includes("poster=") && !bare.includes('reveal="auto"'));

  const full = embedPage({
    glbBase64: GLB, title: "bracket", look,
    poster: "data:image/jpeg;base64,AAAA",
    editUrl: "https://brepcode.com/#m=abc-123",
  });
  check("a poster is shown first", full.includes('poster="data:image/jpeg;base64,AAAA"'));
  check("...and the model is swapped in as soon as it is ready", full.includes('reveal="auto"'));
  check("...starting that load AT ONCE, not on scroll", full.includes('loading="eager"'));
  check("the edit link is offered", full.includes("https://brepcode.com/#m=abc-123"));
  check("...and says what it does", /Edit the code/.test(full));

  // No link beats a broken one: when the model will not fit in a URL the
  // caller passes nothing, and the button must simply not appear.
  check("no edit url => no button", !/Edit the code/.test(bare));

  // The title is a filename a person typed, and the url is built from it.
  const nasty = embedPage({ glbBase64: GLB, title: "</title><script>x</script>" });
  check("the title cannot break out of the document",
    !nasty.includes("<script>x</script>") && nasty.includes("&lt;/title&gt;"));
  const nastyUrl = embedPage({ glbBase64: GLB, title: "t", editUrl: 'https://x/"onmouseover="y' });
  check("...nor can the edit url break out of its attribute",
    !nastyUrl.includes('"onmouseover="y'));

  let threw = "";
  try { embedPage({ title: "no model" }); } catch (e) { threw = e.message; }
  check("a page with no model is refused, by name", /base64 GLB/.test(threw), threw);
}

// ---- a shared link has to be openable by someone ELSE ---------------------
//
// The desktop app serves itself over a private app:// scheme (file:// gives ES
// modules an opaque origin, so app:// is the fix for that — see
// desktop/main.cjs). location.origin there is "app://bundle", so a share link
// built from the current origin came out as app://bundle/index.html#m=... —
// a URL only that one exe can resolve. Reported as "the URL doesn't work in
// the exe, but it's the same zip as the site": the model in the fragment was
// always fine, it was the address in front of it that nobody could open.
{
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");
  console.log("\na share link points somewhere a stranger can open\n");

  check("the app knows its public home",
    /\|\| "https:\/\/brepcode\.com\/brep\/index\.html";/.test(HTML));
  check("...and only trusts the current origin on http(s)",
    /\/\^https\?:\$\/\.test\(location\.protocol\)/.test(HTML));
  // Not pinned to const/let: the short-link option reassigns this, and the
  // contract is "built from shareBase()", not which keyword declares it.
  check("the share link is built from it", /\b(?:const|let) url = shareBase\(\) \+ frag;/.test(HTML));
  // The SHORT link has to come from the same place. Built from a hardcoded
  // domain it would work on the site and hand the exe an address only the
  // site can open — which is exactly the bug the long link already had.
  // bestShortUrl, not shortUrl: it picks between the tidy /m/name form and the
  // #s=name fragment depending on what the host answers to. Either way the
  // ORIGIN still comes from shareBase(), which is the part that matters here.
  check("...and so is the short one", /cl\.bestShortUrl\(shareBase\(\),/.test(HTML));
  check("...every time it is built, with none left on the old call",
    (HTML.match(/cl\.bestShortUrl\(shareBase\(\),/g) || []).length === 3
      // one exception, the AR QR code: /m/name redirects to a fragment of its
      // own, which would drop the "ar=1" riding on the end
      && (HTML.match(/cl\.shortUrl\(shareBase\(\)/g) || []).length === 1
      && /would drop the "ar=1" the QR code needs\s+const deskLink = \(slug\) => cl\.shortUrl\(shareBase\(\), slug\);/.test(HTML),
    `${(HTML.match(/cl\.bestShortUrl\(shareBase\(\),/g) || []).length} of 3`);
  check("...and so is the published page's edit link",
    /if \(frag\) editUrl = shareBase\(\) \+ frag;/.test(HTML));
  check("no share URL is still built from the raw origin",
    !/const url = location\.origin \+ location\.pathname \+ frag;/.test(HTML));
  // The embed page is hosted on someone else's site, so ITS edit link must be
  // absolute and public — never this origin, not even in a browser.
  check("the embed page links to the public site, not wherever it was made",
    /embedEdit = PUBLIC_SITE \+ frag;/.test(HTML));
  check("...and the public site is the page that READS the fragment, not the root",
    /"https:\/\/brepcode\.com\/brep\/index\.html"/.test(HTML));
  check("...overridable by the deployment without a rebuild",
    /window\.__BREPCODE_PUBLIC_URL/.test(HTML));

  // The predicate itself, against every scheme this app actually runs under.
  // The app lives at /brep/index.html. A link to the domain root opens a page
  // that never reads the fragment — which is why an exe-made link "did not
  // work" even after it stopped emitting app:// URLs.
  const SITE = "https://brepcode.com/brep/index.html";
  const shareBase = (protocol, origin, pathname) =>
    (/^https?:$/.test(protocol) ? origin + pathname : SITE);
  for (const [proto, origin, path, want, why] of [
    ["https:", "https://brepcode.com", "/", "https://brepcode.com/", "the live site"],
    ["http:", "http://localhost:5320", "/viewer/index.html",
      "http://localhost:5320/viewer/index.html", "a local dev server"],
    ["app:", "app://bundle", "/index.html", SITE, "the desktop exe"],
    ["app:", "app://bundle", "/", SITE, "the exe, however it addresses itself"],
    ["file:", "file://", "/C:/x/index.html", SITE, "opened straight off disk"],
  ]) {
    check(`${why} -> ${want}`, shareBase(proto, origin, path) === want,
      shareBase(proto, origin, path));
  }

  // Publishing without a GLB gives a page showing a PHOTOGRAPH of the model
  // rather than the model. That is allowed — a still page beats no page — but
  // it must not happen silently, which is how "the published page is just an
  // ugly pic" became a mystery instead of a message.
  check("a failed GLB pack is reported, not swallowed",
    /glbFailed = String\(err\?\.message \|\| err\);/.test(HTML));
  check("...and the user is told the page will be a still",
    /will show the still thumbnail, not a `\s*\+ `model you can spin/.test(HTML));

  // ---- the consolidated list --------------------------------------------
  //
  // Twelve rows became six. Anything that PICKS BETWEEN outputs is a dropdown,
  // because the dialog exports exactly one thing; the single checkbox does not
  // choose between exports, it changes the one output — and says so.
  console.log("\nExport dialog: one row, several files\n");

  const listRows = [...HTML.matchAll(/<button data-fmt="([^"]+)"(?:\s+data-group="([^"]+)")?/g)]
    .map((m) => ({ fmt: m[1], group: m[2] || null }));
  // ten since "See it on your desk" moved in from the top-right corner; eleven with Product shots
  check("the list is eleven rows (two of them conditional)",
    listRows.length === 11, `${listRows.length}: ${listRows.map((r) => r.fmt).join(", ")}`);
  for (const gone of ["stl", "obj", "3mf-parts", "step-curved", "embed"]) {
    check(`"${gone}" no longer has a row of its own`,
      !listRows.some((r) => r.fmt === gone));
  }
  for (const [fmt, group] of [["3mf", "mesh"], ["step", "step"], ["glb", "glb"]]) {
    check(`"${fmt}" leads the ${group} group`,
      listRows.some((r) => r.fmt === fmt && r.group === group));
  }

  // The dropdowns must offer exactly the formats the group claims, or a
  // variant becomes unreachable — which is how an export silently disappears.
  const optionsOf = (id) => {
    const block = HTML.match(new RegExp(`<select id="${id}">([\\s\\S]*?)</select>`));
    return block ? [...block[1].matchAll(/value="([^"]+)"/g)].map((m) => m[1]) : [];
  };
  const meshOpts = optionsOf("mesh-variant");
  check("Mesh offers 3MF, laid-out 3MF, STL and OBJ",
    JSON.stringify(meshOpts) === JSON.stringify(["3mf", "3mf-parts", "stl", "obj"]), meshOpts.join(","));
  check("...defaulting to 3MF, which is the one that carries colour",
    meshOpts[0] === "3mf");
  const stepOpts = optionsOf("step-variant");
  check("STEP offers faceted and true-curved",
    JSON.stringify(stepOpts) === JSON.stringify(["step", "step-curved"]), stepOpts.join(","));
  check("...defaulting to faceted, which needs no 11 MB download",
    stepOpts[0] === "step");
  check("the GLB box names the extension it changes the file to",
    /id="glb-wrap"[\s\S]{0,220}<b>\.html<\/b>[\s\S]{0,80}<b>\.glb<\/b>/.test(HTML));

  // Every format the dialog can land on needs an extension, or the filename
  // line has nothing to say and quietly renders blank.
  for (const fmt of ["stl", "obj", "3mf", "3mf-parts", "step", "step-curved", "svg", "glb", "embed"]) {
    check(`"${fmt}" declares the extension it writes`,
      new RegExp(`"?${fmt.replace(/[-]/g, "\\-")}"?: \\{ kind: "[a-z]+", ext: "`).test(HTML));
  }

  // ---- rows that hide must actually collapse -----------------------------
  //
  // An ID selector outranks the browser's own `[hidden] { display: none }`.
  // #publish-row set `display: block` that way and so kept 600px of height on
  // every format that was not Publish, shoving the real options a screenful
  // below the fold of a panel that looked empty. Any row the dialog toggles
  // with .hidden and also styles by ID needs the guard said out loud.
  console.log("\nHidden option rows collapse\n");
  const TOGGLED = ["publish-row", "mesh-variant-row", "step-variant-row", "glb-wrap-row",
    "mf-colour-row", "mf-printer-row", "mf-nozzle-row", "plate-row", "printer-row", "nozzle-row", "layer-row",
    "walls-row", "infill-row", "pattern-row", "skin-row", "stagger-row", "supports-row",
    "style-row", "angle-row", "gcode-row", "gcode-text-row"];
  for (const id of TOGGLED) {
    const rule = HTML.match(new RegExp(`#${id}\\s*\\{([^}]*)\\}`));
    if (!rule || !/display\s*:/.test(rule[1])) continue;   // no ID display rule, nothing to beat
    check(`#${id} sets display by ID, so it guards [hidden]`,
      new RegExp(`#${id}\\[hidden\\]\\s*\\{[^}]*display\\s*:\\s*none`).test(HTML),
      rule[1].trim());
  }

  // ---- the blueprint ------------------------------------------------------
  //
  // The header BUTTON is gone. The SVG blueprint in the export dialog is the
  // same drawing, and the button carried a speculative background projection
  // that ran replicad on the MAIN thread 1.5s after every edit — minutes, on an
  // organic model — to light a readiness dot. Paying that for a button nobody
  // asked to press was the wrong trade.
  //
  // What still matters is the drawing itself and the desktop hand-off, both of
  // which the SVG export continues to use.
  console.log("\nBlueprint\n");
  check("the button and its overflow entry are gone",
    !/id="blueprint-btn"/.test(HTML) && !/data-act="blueprint-btn"/.test(HTML));
  check("...and so is the projection it fired after every edit",
    !/bpIdle = setTimeout\(\(\) => \{ buildBlueprint\(\)/.test(HTML),
    "it ran on the main thread and could take minutes");
  check("the SVG blueprint is still offered in the export dialog",
    /data-fmt="svg">SVG blueprint/.test(HTML));
  check("...and is still built on demand", /async function buildBlueprint\(\)/.test(HTML));
  check("a superseded drawing is revoked, not leaked",
    /URL\.revokeObjectURL\(bp\.url\)/.test(HTML));

  const BP = readFileSync(new URL("../desktop/blueprint.cjs", import.meta.url), "utf8");
  check("the desktop handler refuses anything that is not an SVG",
    /\^\\s\*<\(\\\?xml\|svg\)\\b/.test(BP));
  check("...and reports openPath's message rather than assuming success",
    /const err = await shell\.openPath\(file\);\s*\n\s*if \(err\)/.test(BP));
  const PRELOAD = readFileSync(new URL("../desktop/preload.cjs", import.meta.url), "utf8");
  check("the bridge exposes it", /openBlueprint: \(name, svg\)/.test(PRELOAD));
  const MAIN = readFileSync(new URL("../desktop/main.cjs", import.meta.url), "utf8");
  check("the main process registers it", /blueprint\.register\(\);/.test(MAIN));
}

// The export dialog is the app's explainer surface, and it had three problems
// reported off one screenshot: em dashes against house style, checkbox labels
// crushed to one word per line, and a publish blurb that never said WHERE the
// stash lives. Each has a pin here.
{
  console.log("\nthe export dialog explains itself properly\n");
  const { readFileSync } = await import("node:fs");
  const HTML = readFileSync(new URL("../viewer/index.html", import.meta.url), "utf8");

  const block = HTML.slice(HTML.indexOf("const EXPORT_FORMATS = {"), HTML.indexOf("};", HTML.indexOf("const EXPORT_FORMATS = {")));
  const descDashes = (block.match(/—/g) || []).length;
  check("no em dashes in any format description", descDashes === 0, `${descDashes} found`);
  const optDashes = [...HTML.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].filter((m) => m[1].includes("—")).length;
  check("...nor in any dropdown option label", optDashes === 0, `${optDashes} found`);

  check("the publish blurb says where the stash lives",
    /The stash lives on the site itself, not in this browser/.test(block),
    "without this, 'your stashed gallery' reads as browser storage that clearing data would eat");

  // 44px is the little label gutter ("Format", "Surfaces"). The .pub-opt
  // sentence-spans were caught by the same rule, which crushed "Download the
  // model" into a one-word tower. Measured after the override: 410px wide,
  // five rows of uniform 46px.
  check("checkbox sentences escape the 44px label gutter",
    /#exp-opts \.pub-opt > span \{[\s\S]{0,80}?flex: 1 1 auto/.test(HTML));

  // The published thumbnail frames the WHOLE model. It used to be the live
  // view verbatim, so publishing while zoomed in put a cropped corner in the
  // gallery. Verified in-page: camera 6mm from a 30mm part, snapshot border
  // 100% background, model present in the centre.
  check("the publish snapshot frames the model, not the current zoom",
    /__brepQuicksaveSnapshot[\s\S]{0,900}?getBoundingSphere/.test(HTML));
  check("...keeping the user's viewing angle",
    /__brepQuicksaveSnapshot[\s\S]{0,1200}?camera\.position\.clone\(\)\.sub\(controls\.target\)/.test(HTML));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);

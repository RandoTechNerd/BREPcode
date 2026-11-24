// What is on screen, read off the editor's text: the answer an assistant needs
// before it changes anything, because the right edit depends on it. A catalog
// design is turned by its dials, a STEP file opened as its own solid is edited
// by its faces, a dropped STL is a mesh that fillet() will not round, and code
// somebody wrote is edited where they wrote it.
//
//   whatIsOnScreen(code) -> {
//     kind      "empty" | "catalog" | "step-code" | "imported-solid" |
//               "imported-mesh" | "openscad" | "jscad" | "python" | "code"
//     catalog   the family id of a catalog design, else null
//     assembly  true when the code returns assembly({...})
//     imports   [{ name, kind: "mesh" | "solid" }]  every file the code names
//     how       one or two sentences: how THIS kind of model is changed
//   }
//
// get_state.screen in the app (viewer/index.html) and guide("screen") for the
// long form (agent/guide.mjs). No DOM and no kernel: test/mcp.js runs it in Node.

const HOW = {
  empty: "Nothing of theirs is on screen (it is empty, or the cube the app opens with). For a real thing, catalog_find with apply: true first; otherwise write it with set_code.",
  catalog: "A design from the app's catalog. Change a size with set_param on its dials (get_state.params). For anything a dial cannot do use edit_code, and keep the header line and the const dials exactly as they are.",
  "step-code": "A STEP file the app rebuilt as ordinary BREPcode with dials. Edit it like any code: set_param for a size, edit_code for a feature.",
  "imported-solid": "A STEP file open as its own exact solid, in the file's own coordinates. Wrap importedSolid(...) to change it: difference() with drill() for a hole, union() to add, fillet / chamfer by edge name or { at }, pushFace / moveFace / deleteFace by face name. A pinned spot gives the names.",
  "imported-mesh": "A mesh file (STL, OBJ, 3MF) they dropped in. It has no faces or edges to name: cut, drill, add, stretch and scale work, fillet() does not. Read where it sits from get_state.box or ruler_view before placing anything. guide(\"mesh\").",
  openscad: "OpenSCAD source: the editor builds it as it is. Keep editing it in OpenSCAD, do not mix BREPcode calls into it.",
  jscad: "JSCAD source: the editor builds it as it is. Keep editing it as JSCAD, do not mix BREPcode calls into it.",
  python: "build123d / CadQuery style Python: the editor builds it as it is. Keep editing it in that language.",
  code: "BREPcode they or you wrote. Change it with edit_code where the feature is made, quoting the text exactly as it stands; set_param for a named size.",
};

/** What kind of model the editor holds, and how that kind is changed. */
export function whatIsOnScreen(code) {
  const src = String(code || "");
  const imports = [];
  for (const m of src.matchAll(/\b(importedMesh|importedSolid)\s*\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) {
    let name = m[2];
    try { name = JSON.parse(name[0] === "'" ? `"${name.slice(1, -1).replace(/"/g, '\\"')}"` : name); } catch { name = name.slice(1, -1); }
    const kind = m[1] === "importedSolid" ? "solid" : "mesh";
    if (!imports.some((p) => p.name === name && p.kind === kind)) imports.push({ name, kind });
  }
  const catalog = /From the BREPcode catalog:\s*([\w-]+)/.exec(src)?.[1] || null;
  const bare = src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  let kind = "code";
  if (!bare.trim()) kind = "empty";
  else if (catalog) kind = "catalog";
  else if (/^\s*\/\/ Converted from STEP\b/.test(src)) kind = "step-code";
  else if (imports.some((p) => p.kind === "solid")) kind = "imported-solid";
  else if (imports.length) kind = "imported-mesh";
  else if (/^\s*(from\s+build123d|import\s+cadquery|from\s+cadquery)\b/m.test(bare)) kind = "python";
  else if (/require\(\s*["']@jscad\/modeling["']\s*\)|from\s+["']@jscad\/modeling["']/.test(bare)) kind = "jscad";
  else if (/\$fn\s*=|^\s*module\s+\w+\s*\(/m.test(bare) && !/\b(const|let|return)\b/.test(bare)) kind = "openscad";
  const assembly = /\bassembly\s*\(\s*\{/.test(bare);
  let how = HOW[kind];
  if (kind !== "imported-mesh" && kind !== "imported-solid" && imports.length) {
    how += imports.some((p) => p.kind === "mesh")
      ? " It also uses an imported mesh: guide(\"mesh\") before cutting that."
      : " It also uses an imported exact solid, edited by face and edge names.";
  }
  if (assembly) how += " It is an assembly() of named parts: run check_fit after a change. guide(\"assembly\").";
  return { kind, catalog, assembly, imports, how };
}

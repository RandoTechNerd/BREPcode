// WebMCP: BREPcode's tools, offered to an AI agent working IN the browser.
//
// The desktop app reaches Claude Code / Claude Desktop through
// agent/mcp-server.mjs. This is the web page's equivalent: a browser agent
// calls set_code instead of typing into the editor. Both end in the same
// window.__brepAgent.run({ action }), so the two cannot drift in behaviour;
// test/webmcp.js keeps the names and required fields in step with the MCP
// server's list.
//
// The API is document.modelContext (Chrome: behind
// chrome://flags/#enable-webmcp-testing, and an origin trial from Chrome 149).
// It started life as navigator.modelContext, so both are looked for. Where
// neither exists this does nothing at all.
//
// Chrome's guidance, which the list below keeps to (and the test enforces):
// a description of 500 characters or less, 150 per parameter, names under 30.
// Tools answer with a string, so results are JSON text.
//
// Left out on purpose: screenshot and render (a browser agent already sees the
// page), and save_stl / export_parts (the page never writes files for an
// agent; the person presses Export).

const S = { type: "string" };
const VIEWS = ["home", "top", "front", "right", "left", "up", "down", "opposite"];

// name, description, properties, required, readOnly
export const TOOLS = [
  { name: "get_state", readOnly: true,
    description: "What is in the BREPcode editor right now: the code, the model name, the build status and message, the model's size in mm, the named parameters with their values, and selection: the spot the user right-clicked to ask about (point, normal, face, edges, the call that made it and its body), or null. selections: every spot tagged for the same question, in pin order. Call this first, and again after the user may have typed.",
    properties: {}, required: [] },
  { name: "set_code",
    description: "Replace the editor's contents and build it: the model on screen changes. Returns get_state's fields; status.kind 'err' means the build FAILED and status.text says why. Goes through the undo stack, so the user can Ctrl+Z it. Source can be BREPcode DSL, OpenSCAD or JSCAD, in millimetres.",
    properties: { code: { ...S, description: "the complete new source" }, name: { ...S, description: "optional model name, used for exported filenames" } },
    required: ["code"] },
  { name: "edit_code",
    description: "Change part of the editor's code without rewriting it: exact find-and-replace edits, applied in order, then a build. Prefer this to set_code for changes to an existing model. Each 'old' must match the current code exactly once, or nothing changes and the error says why. Returns get_state's fields plus edited. Undoable.",
    properties: { edits: { type: "array", minItems: 1, description: "the replacements, applied in order", items: { type: "object", properties: { old: { ...S, description: "exact text in the editor now" }, new: { ...S, description: "its replacement (empty deletes it)" } }, required: ["old", "new"] } } },
    required: ["edits"] },
  { name: "build",
    description: "Rebuild whatever is in the editor now, without changing it. Use after the user says they have edited the code themselves.",
    properties: {}, required: [] },
  { name: "set_param",
    description: "Turn one of the model's named parameters (the sliders the user sees) and rebuild. Cheaper than rewriting the source for a dimension change.",
    properties: { name: { ...S, description: "the parameter name from get_state.params" }, value: { description: "the new value" }, index: { type: "number", description: "for a vector parameter, which component" } },
    required: ["name", "value"] },
  { name: "set_view",
    description: "Point the camera at a named angle.",
    properties: { view: { ...S, enum: VIEWS } }, required: ["view"] },
  { name: "fit",
    description: "Frame the model in the viewport. Use when a part has grown or shrunk and runs off the edge of the view.",
    properties: {}, required: [] },
  { name: "catalog_find",
    description: "Ask the catalog of 200+ tested, printable designs for a plain-words request ('a phone stand for my iPhone 16', 'a hook for my yoga mat'). Returns found:true with the family, title, what it was sized for, a question to relay if one is open, the dial values and the code; or found:false with suggestions. With apply:true the design is put on screen (undoable). Call this BEFORE writing a common thing yourself with set_code.",
    properties: { text: { ...S, description: "the user's request, in their words" }, apply: { type: "boolean", description: "put the design on screen now (default false)" } },
    required: ["text"] },
  { name: "catalog_list", readOnly: true,
    description: "What the catalog covers: every family's id, title, names and example requests, or one category's (desk, wall, storage, kitchen, bathroom, garage, garden, electronics, home, fitness, gaming, pets, travel, kids, printer, vehicle, decor, access).",
    properties: { category: { ...S, description: "optional category id" } }, required: [] },
];

// Register every tool with the browser. `run` is window.__brepAgent.run.
// Returns { tools, refused }, filled in as the browser answers: a name is in
// `tools` once it was taken. Also kept on window.__brepWebMCP so it can be
// read from the DevTools console.
export function offerTools(mc, run) {
  const offered = { supported: !!mc?.registerTool, tools: [], refused: [] };
  if (!offered.supported) return offered;
  const refuse = (name) => (e) => offered.refused.push({ name, error: String(e?.message || e) });
  for (const t of TOOLS) {
    try {
      Promise.resolve(mc.registerTool({
        name: t.name, description: t.description,
        inputSchema: { type: "object", properties: t.properties, required: t.required },
        ...(t.readOnly ? { annotations: { readOnlyHint: true } } : {}),
        execute: async (input) => JSON.stringify(await run({ ...(input || {}), action: t.name })),
      })).then(() => offered.tools.push(t.name), refuse(t.name));
    } catch (e) { refuse(t.name)(e); }   // an older or stricter draft: the page works the same without it
  }
  return offered;
}

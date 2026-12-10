// Tags: what a piece of a model IS ("hinge", "snap", "dovetail", "pin", "gear"), riding on the node that made it.
//
// The verbs that build a joint mark their result with tagged(); assembly() gathers every mark inside a part's
// shape with tagsIn(), so a part with a snap hook unioned into it is tagged "snap" without anyone typing it.
// The tags then travel with the part: get_state, parts.csv, Strength Lab and its run log. No imports, so any
// module can use it without a cycle.
export function tagged(n, ...tags) {
  if (!n || !n.__brepscript) return n;
  return { ...n, meta: { ...(n.meta || {}), tags: [...new Set([...(n.meta?.tags || []), ...tags])] } };
}
// every tag marked anywhere inside a shape (moves, booleans, cutters and groups included)
export function tagsIn(shape, cap = 6000) {
  const out = [], seen = new Set(), todo = [shape];
  while (todo.length && seen.size < cap) {
    const n = todo.pop();
    if (!n || typeof n !== "object" || seen.has(n)) continue;
    seen.add(n);
    for (const t of n.meta?.tags || []) if (!out.includes(t)) out.push(t);
    if (n.child) todo.push(n.child);
    if (Array.isArray(n.children)) for (const c of n.children) todo.push(c);
  }
  return out;
}

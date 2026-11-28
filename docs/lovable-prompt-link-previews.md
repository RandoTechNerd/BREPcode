Two jobs: install the attached BREPcode-site.zip, then make /m/ links preview as the model being shared.

PART 1. Install the zip over public/brep/

1. Copy every file in the zip into public/brep/ byte-for-byte, keeping its folder path. Delete files in public/brep/ that are not in the zip, EXCEPT public/brep/quicksave.js and any large .wasm files you already serve from the asset store (keep those redirects exactly as they are).
2. Do not open, reformat or rewrite any file. Large files must be copied whole, not written as text. These must end up at exactly these sizes:
   - vendor/three/three.core.js: 385,386 bytes
   - vendor/kernel/PartHistory-CIahaME9.js: 9,567,757 bytes
   - vendor/kernel/deepClone-DtPu-m_d.js: 1,359,030 bytes
   - vendor/kernel/manifold-BMpifP1p.js: 2,052,761 bytes
   - vendor/bwip/bwipp.mjs: 2,085,640 bytes
   - vendor/webllm/index.js: 6,814,447 bytes
   If any file in public/brep/ is exactly 1,048,576 bytes, it was cut off: copy it again.
3. Check: public/brep/locked-key.js exists and contains mode: "premium"; public/brep/sw.js contains "brep-vendor-589a046520a5".

PART 2. Link previews for brepcode.com/m/<name>

A. Replace the whole of src/routes/m.$slug.tsx with exactly this:

```tsx
import { createFileRoute } from "@tanstack/react-router";

// /m/:slug -> the static viewer, with the slug handed over in the hash.
//
// A link that exists gets a tiny page first, so a link posted anywhere
// (LinkedIn, Facebook, X, Discord, a text message) previews as THAT model:
// its name as the title and its own picture (saved with the link, see
// /api/public/links ?preview=1) as the image. A visitor is sent on into the
// app at once (meta refresh plus script), the same place the redirect went.
// An unknown name, or a lookup that fails, is the plain redirect as before.

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const redirect = (target: string) =>
  new Response(null, {
    status: 307,
    headers: { location: target, "cache-control": "public, max-age=60" },
  });

export const Route = createFileRoute("/m/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const raw = String(params.slug ?? "");
        const target = `/brep/index.html#s=${encodeURIComponent(raw)}`;
        const slug = raw.toLowerCase();
        if (!SLUG_RE.test(slug)) return redirect(target);

        let name = "";
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data } = await supabaseAdmin
            .from("short_links")
            .select("name")
            .eq("slug", slug)
            .maybeSingle();
          if (!data) return redirect(target);
          name = String(data.name || slug).slice(0, 120);
        } catch {
          return redirect(target);
        }

        const title = `${name} | BREPcode`;
        const desc = `${name}: a 3D model on BREPcode. Open it to turn it, resize it with sliders and download it to print. Free, in your browser.`;
        const url = `https://brepcode.com/m/${slug}`;
        const image = `https://brepcode.com/api/public/links?slug=${slug}&preview=1`;
        const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="${url}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="BREPcode" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="${url}" />
<meta property="og:image" content="${image}" />
<meta property="og:image:type" content="image/jpeg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(desc)}" />
<meta name="twitter:image" content="${image}" />
<meta http-equiv="refresh" content="0; url=${esc(target)}" />
<script>location.replace(${JSON.stringify(target)});</script>
<style>body{background:#0b0f16;color:#dbe6f2;font:15px/1.6 system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;text-align:center}a{color:#7fd4ff}</style>
</head>
<body><p>Opening ${esc(name)}&hellip;<br /><a href="${esc(target)}">Open it in BREPcode</a></p></body>
</html>
`;
        return new Response(html, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" },
        });
      },
    },
  },
  component: () => null,
});
```

B. In src/routes/api/public/links.ts make these five edits and change nothing else:

B1. Right after the function byteLength(...) { ... } add:

```ts
// ---- link preview pictures
const PREVIEW_BUCKET = 'quicksaves'
const MAX_PREVIEW_BYTES = 450 * 1024
const previewPath = (slug: string) => `link-previews/${slug}.jpg`
const SITE_CARD = 'https://brepcode.com/brep/social/brepcode-main.jpg'

// A JPEG data URL -> its bytes, or null when it is not a real, small JPEG.
function previewBytes(value: unknown): Uint8Array | null {
  if (typeof value !== 'string') return null
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(value)
  if (!m) return null
  let bin: string
  try { bin = atob(m[1]!) } catch { return null }
  if (bin.length < 1000 || bin.length > MAX_PREVIEW_BYTES) return null
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  // a JPEG starts FF D8 FF
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return null
  return bytes
}

// Store it. A failure never fails the link itself: the picture is a nicety.
async function storePreview(slug: string, bytes: Uint8Array | null): Promise<boolean> {
  if (!bytes) return false
  try {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
    const { error } = await supabaseAdmin.storage
      .from(PREVIEW_BUCKET)
      .upload(previewPath(slug), bytes, { contentType: 'image/jpeg', upsert: true })
    return !error
  } catch {
    return false
  }
}
```

B2. In the GET handler, directly after the line
    if (!SLUG_RE.test(slug)) return json(request, { error: 'invalid slug' }, 400)
(the one that follows reading `slug` from the query, before the short_links lookup) add:

```ts
        // the preview picture, or the site card when this link has none
        if (params.get('preview') === '1') {
          const { supabaseAdmin } = await import('@/integrations/supabase/client.server')
          try {
            const { data: blob, error } = await supabaseAdmin.storage.from(PREVIEW_BUCKET).download(previewPath(slug))
            if (!error && blob) {
              return new Response(blob, {
                headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=300', ...cors(request) },
              })
            }
          } catch { /* fall back to the site card */ }
          return new Response(null, { status: 302, headers: { location: SITE_CARD, 'cache-control': 'public, max-age=60' } })
        }
```

B3. In the POST handler, replace the final
    return json(request, data, 201)
with:

```ts
        const preview = await storePreview(slug, previewBytes(body['preview']))
        return json(request, { ...data, preview }, 201)
```

B4. In the PATCH handler, replace
    if (!Object.keys(patch).length)
      return json(request, { error: 'nothing to update (send payload and/or name)' }, 400)
with:

```ts
        const pic = previewBytes(body['preview'])
        if (!Object.keys(patch).length) {
          // a new preview picture alone (the owner opened their link again)
          if (pic) return json(request, { slug, preview: await storePreview(slug, pic) })
          return json(request, { error: 'nothing to update (send payload, name and/or preview)' }, 400)
        }
        const previewSaved = await storePreview(slug, pic)
```

B5. In the PATCH handler, replace the final
    return json(request, data)
with:

```ts
        return json(request, { ...data, preview: previewSaved })
```

Keep the owner-secret check in PATCH exactly as it is: only a link's owner may change its picture. No database migration is needed (pictures go in the existing quicksaves storage bucket).

When done, report: the sizes from Part 1 step 2, the two checks from Part 1 step 3, and confirm the five edits in links.ts and the new m.$slug.tsx.

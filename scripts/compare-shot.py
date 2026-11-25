# Run with:  python scripts/compare-shot.py <reference photo> <render> <out.png> [--grid=8]
#
# Put a render next to the reference photo it is meant to match, the way a
# person checks it: both trimmed to the object (white or transparent margins
# cut off), scaled to the SAME HEIGHT, side by side, with a ruled grid over
# both (same rows and columns on each), plus a third panel where the render's
# outline is drawn over the photo. Then the differences are things you can
# name: "the bay top is at row 4.1 in the photo, 4.6 in the render", "the
# photo's front corner is rounded, the render's is square".
#
# It also prints the trimmed boxes' aspect ratios (width / height): if those
# differ by more than a few percent, the camera angle or the proportions are
# off, fix that BEFORE any detail.
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps

args = [a for a in sys.argv[1:] if not a.startswith("--")]
opt = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--") and "=" in a)
if len(args) < 3:
    print(__doc__ if __doc__ else "usage: compare-shot.py ref render out.png [--grid=8]")
    sys.exit(1)
GRID = int(opt.get("grid", 8))
H = int(opt.get("height", 900))


def trimmed(path):
    im = Image.open(path).convert("RGBA")
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
    flat = Image.alpha_composite(bg, im).convert("RGB")
    # what is not (nearly) white is the object
    # what is not (nearly) white is the object; a soft floor shadow (light, colourless) is not the object either
    px = flat.load()
    mask = Image.new("L", flat.size, 0)
    mp = mask.load()
    for yy in range(flat.height):
        for xx in range(flat.width):
            r, g, b = px[xx, yy]
            lo, hi = min(r, g, b), max(r, g, b)
            if not (lo > 150 and hi - lo < 14) and not (lo > 236):
                mp[xx, yy] = 255
    mask = mask.filter(ImageFilter.MedianFilter(5))
    # --raw: the render was made from the photo's solved camera (render camera:), so its pixels already line up
    # with the photo's: keep the whole frame, no trimming
    box = (0, 0, flat.width, flat.height) if "--raw" in sys.argv else (mask.getbbox() or (0, 0, flat.width, flat.height))
    crop = flat.crop(box)
    m = mask.crop(box)
    s = H / crop.height
    size = (max(1, round(crop.width * s)), H)
    return crop.resize(size, Image.LANCZOS), m.resize(size, Image.NEAREST), box


ref, refMask, refBox = trimmed(args[0])
ren, renMask, renBox = trimmed(args[1])
ar = lambda b: (b[2] - b[0]) / (b[3] - b[1])
print(f"reference box {refBox}  aspect {ar(refBox):.3f}")
print(f"render    box {renBox}  aspect {ar(renBox):.3f}  ({(ar(renBox) / ar(refBox) - 1) * 100:+.1f}% vs reference)")


def ruled(im, label):
    im = im.copy()
    d = ImageDraw.Draw(im)
    for i in range(1, GRID):
        y = round(im.height * i / GRID)
        d.line([(0, y), (im.width, y)], fill=(0, 150, 255), width=1)
        d.text((3, y + 2), str(i), fill=(0, 110, 220))
    cols = max(1, round(GRID * im.width / im.height))
    for i in range(1, cols):
        x = round(im.width * i / cols)
        d.line([(x, 0), (x, im.height)], fill=(0, 150, 255), width=1)
    d.text((6, 6), label, fill=(220, 0, 0))
    return im


# the overlay: the photo, faded, with the render's silhouette edge in red, both stretched to the photo's box
over = ImageOps.grayscale(ref).convert("RGB").point(lambda v: 150 + v * 105 // 255)
edge = renMask.resize(ref.size, Image.NEAREST).filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 0 else 0)
edge = edge.filter(ImageFilter.MaxFilter(3))
over.paste((230, 0, 0), (0, 0), edge)
refEdge = refMask.filter(ImageFilter.FIND_EDGES).point(lambda v: 255 if v > 0 else 0).filter(ImageFilter.MaxFilter(3))
over.paste((0, 120, 255), (0, 0), refEdge)

panels = [ruled(ref, "REFERENCE"), ruled(ren, "RENDER"), ruled(over, "OUTLINES: blue photo, red render")]
gap = 16
out = Image.new("RGB", (sum(p.width for p in panels) + gap * (len(panels) - 1), H), (255, 255, 255))
x = 0
for p in panels:
    out.paste(p, (x, 0))
    x += p.width + gap
out.save(args[2])
iou_a = renMask.resize(ref.size, Image.NEAREST)
inter = ImageChops.multiply(iou_a, refMask).histogram()[255]
union = ImageChops.lighter(iou_a, refMask).histogram()[255]
print(f"silhouette IoU {inter / max(1, union):.3f}  (1.0 = the outlines match)")
print(f"saved {args[2]}")
